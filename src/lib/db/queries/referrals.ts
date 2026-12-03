import { randomInt, randomUUID } from "crypto";
import { pool } from "@/lib/db/connection";
import {
  getActiveSubscriptionExpiresAt,
  type DbExecutor,
} from "@/lib/db/queries/subscriptions";
import { getUserById } from "@/lib/db/queries/users";
import { isUserSuspended } from "@/lib/auth/lastActive";
import { getTrialEndsAt } from "@/lib/payments/access";
import {
  REFERRAL_MAX_REWARDED,
  REFERRAL_REQUIRED_STUDY_DAYS,
  REFERRAL_REWARD_DAYS,
  generateInviteCode,
  inviterMayBeRewarded,
  isInviteCodeFormat,
  referralRewardWindow,
} from "@/lib/referrals/referralRules";
import type { UserId } from "@/types/schema";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

/**
 * Invite a friend (migration 20261203_referrals.sql). Rules live in
 * lib/referrals/referralRules.ts. Every entry point is safe before the
 * migration runs: no tables → no codes, no referrals, no rewards.
 */

let tablesKnownToExist = false;

export async function hasReferralTables(): Promise<boolean> {
  if (tablesKnownToExist) return true;
  type Row = RowDataPacket & { n: number };
  const [rows] = await pool.query<Row[]>(
    `
      SELECT COUNT(*) AS n
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME IN ('user_invite_codes', 'user_referrals')
    `,
  );
  tablesKnownToExist = Number(rows[0]?.n ?? 0) === 2;
  return tablesKnownToExist;
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code: unknown }).code === "ER_DUP_ENTRY"
  );
}

/** The user's invite code, created on first use. Null before the migration. */
export async function getOrCreateInviteCode(userId: UserId): Promise<string | null> {
  if (!(await hasReferralTables())) return null;
  type Row = RowDataPacket & { code: string };
  const read = async () => {
    const [rows] = await pool.query<Row[]>(
      `SELECT code FROM user_invite_codes WHERE user_id = ? LIMIT 1`,
      [userId],
    );
    return rows[0]?.code ?? null;
  };
  const existing = await read();
  if (existing) return existing;

  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode(randomInt);
    try {
      await pool.execute<ResultSetHeader>(
        `INSERT INTO user_invite_codes (user_id, code) VALUES (?, ?)`,
        [userId, code],
      );
      return code;
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      // Either a parallel request created this user's code, or the random
      // code is taken: re-read, then retry with a new code.
      const raced = await read();
      if (raced) return raced;
    }
  }
  throw new Error("getOrCreateInviteCode: could not find a free code");
}

export async function findInviterByCode(code: string): Promise<UserId | null> {
  if (!isInviteCodeFormat(code)) return null;
  if (!(await hasReferralTables())) return null;
  type Row = RowDataPacket & { user_id: string };
  const [rows] = await pool.query<Row[]>(
    `SELECT user_id FROM user_invite_codes WHERE code = ? LIMIT 1`,
    [code],
  );
  return (rows[0]?.user_id as UserId | undefined) ?? null;
}

/**
 * At signup: if `refCode` is a learner's invite code, link the new account to
 * them. Best effort; never throws.
 */
export async function recordReferralAtSignup(
  inviteeId: string,
  refCode: string | null,
): Promise<void> {
  try {
    if (!refCode) return;
    const inviterId = await findInviterByCode(refCode);
    if (!inviterId || inviterId === inviteeId) return;
    await pool.execute<ResultSetHeader>(
      `
        INSERT IGNORE INTO user_referrals (invitee_user_id, inviter_user_id, code)
        VALUES (?, ?, ?)
      `,
      [inviteeId, inviterId, refCode],
    );
  } catch (err) {
    console.error(
      "[referral signup]",
      err instanceof Error ? err.message : String(err),
    );
  }
}

async function grantReferralDays(
  db: DbExecutor,
  userId: UserId,
  createdAt: Date,
  now: Date,
): Promise<Date> {
  const activePlanExpiresAt = await getActiveSubscriptionExpiresAt(userId, db);
  const { startsAt, expiresAt } = referralRewardWindow({
    now,
    activePlanExpiresAt,
    trialEndsAt: getTrialEndsAt(createdAt),
  });
  await db.query<ResultSetHeader>(
    `
      INSERT INTO user_subscriptions (
        id, user_id, plan_key, status, source, starts_at, expires_at
      ) VALUES (?, ?, 'referral', 'active', 'referral', ?, ?)
    `,
    [randomUUID(), userId, startsAt, expiresAt],
  );
  return expiresAt;
}

/**
 * Users already checked and found to have no pending referral. Referrals are
 * only created at signup, so a "no" never turns into a "yes" later.
 */
const noPendingReferral = new Set<string>();
const NO_PENDING_CACHE_LIMIT = 100_000;

/**
 * Reward a pending referral once the invited user has studied on enough
 * different days. Called (throttled) from getCurrentUser; never throws.
 */
export async function maybeRewardReferral(inviteeId: UserId): Promise<void> {
  if (noPendingReferral.has(inviteeId)) return;
  try {
    if (!(await hasReferralTables())) return;

    type PendingRow = RowDataPacket & { inviter_user_id: string };
    const [pending] = await pool.query<PendingRow[]>(
      `
        SELECT inviter_user_id FROM user_referrals
        WHERE invitee_user_id = ? AND status = 'pending'
        LIMIT 1
      `,
      [inviteeId],
    );
    if (!pending[0]) {
      if (noPendingReferral.size >= NO_PENDING_CACHE_LIMIT) noPendingReferral.clear();
      noPendingReferral.add(inviteeId);
      return;
    }

    type DaysRow = RowDataPacket & { days: number };
    const [daysRows] = await pool.query<DaysRow[]>(
      `
        SELECT COUNT(DISTINCT d.day_key) AS days
        FROM (
          SELECT day_key FROM user_daily_learning_time
          WHERE user_id = ? AND learning_time_ms > 0
          UNION
          SELECT day_key FROM user_daily_xp
          WHERE user_id = ? AND xp > 0
        ) d
      `,
      [inviteeId, inviteeId],
    );
    if (Number(daysRows[0]?.days ?? 0) < REFERRAL_REQUIRED_STUDY_DAYS) return;

    await rewardReferral(inviteeId, pending[0].inviter_user_id as UserId);
  } catch (err) {
    console.error(
      "[referral reward]",
      err instanceof Error ? err.message : String(err),
    );
  }
}

async function rewardReferral(inviteeId: UserId, inviterId: UserId): Promise<void> {
  const [invitee, inviter] = await Promise.all([
    getUserById(inviteeId),
    getUserById(inviterId),
  ]);
  if (!invitee) return;

  const now = new Date();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Lock the row so two requests can never reward the same referral twice.
    type LockRow = RowDataPacket & { status: string };
    const [locked] = await conn.query<LockRow[]>(
      `SELECT status FROM user_referrals WHERE invitee_user_id = ? FOR UPDATE`,
      [inviteeId],
    );
    if (locked[0]?.status !== "pending") {
      await conn.rollback();
      return;
    }

    type CountRow = RowDataPacket & { n: number };
    const [countRows] = await conn.query<CountRow[]>(
      `
        SELECT COUNT(*) AS n FROM user_referrals
        WHERE inviter_user_id = ? AND inviter_rewarded_at IS NOT NULL
      `,
      [inviterId],
    );
    const rewardInviter =
      inviter != null &&
      !isUserSuspended(inviter) &&
      inviterMayBeRewarded(Number(countRows[0]?.n ?? 0));

    await grantReferralDays(conn, inviteeId, invitee.createdAt, now);
    if (rewardInviter) {
      await grantReferralDays(conn, inviterId, inviter.createdAt, now);
    }

    await conn.query<ResultSetHeader>(
      `
        UPDATE user_referrals
        SET status = 'rewarded',
            invitee_rewarded_at = ?,
            inviter_rewarded_at = ?
        WHERE invitee_user_id = ?
      `,
      [now, rewardInviter ? now : null, inviteeId],
    );
    await conn.commit();
    noPendingReferral.add(inviteeId);
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export type ReferralSummary = {
  code: string;
  /** Friends who signed up with the code. */
  joined: number;
  /** Friends whose referral earned a reward (for anyone). */
  completed: number;
  /** Rewards the inviter received (≤ maxRewarded). */
  rewarded: number;
  rewardDays: number;
  maxRewarded: number;
  requiredStudyDays: number;
};

/** Invite page data, or null before the migration. */
export async function getReferralSummary(
  userId: UserId,
): Promise<ReferralSummary | null> {
  const code = await getOrCreateInviteCode(userId);
  if (!code) return null;
  type Row = RowDataPacket & {
    joined: number;
    completed: number | null;
    rewarded: number | null;
  };
  const [rows] = await pool.query<Row[]>(
    `
      SELECT
        COUNT(*) AS joined,
        SUM(status = 'rewarded') AS completed,
        SUM(inviter_rewarded_at IS NOT NULL) AS rewarded
      FROM user_referrals
      WHERE inviter_user_id = ?
    `,
    [userId],
  );
  const row = rows[0];
  return {
    code,
    joined: Number(row?.joined ?? 0),
    completed: Number(row?.completed ?? 0),
    rewarded: Number(row?.rewarded ?? 0),
    rewardDays: REFERRAL_REWARD_DAYS,
    maxRewarded: REFERRAL_MAX_REWARDED,
    requiredStudyDays: REFERRAL_REQUIRED_STUDY_DAYS,
  };
}

/** Whether `code` is a learner's invite code (sign-in page banner). */
export async function isValidInviteCode(code: string): Promise<boolean> {
  try {
    return (await findInviterByCode(code)) != null;
  } catch {
    return false;
  }
}

import { randomUUID } from "crypto";
import { pool } from "@/lib/db/connection";
import type { BitpayPlanKey } from "@/lib/payments/plans";
import { getPlanDurationMs } from "@/lib/payments/plans";
import type { UserId } from "@/types/schema";
import type {
  Pool,
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";

/** The shared pool, or a connection inside an open transaction. */
export type DbExecutor = Pool | PoolConnection;

interface SubscriptionExpiryRow extends RowDataPacket {
  expires_at: Date | string;
}

function toDate(value: Date | string | number): Date {
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date value");
  }
  return parsed;
}

interface ExistingTransRow extends RowDataPacket {
  id: string;
}

function isMissingSourceColumnError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const maybe = error as {
    errno?: unknown;
    sqlMessage?: unknown;
  };
  return (
    maybe.errno === 1054 &&
    typeof maybe.sqlMessage === "string" &&
    maybe.sqlMessage.includes("Unknown column 'source'")
  );
}

export async function getActiveSubscriptionExpiresAt(
  userId: UserId,
  db: DbExecutor = pool,
): Promise<Date | null> {
  const [rows] = await db.query<SubscriptionExpiryRow[]>(
    `SELECT expires_at
     FROM user_subscriptions
     WHERE user_id = ?
       AND status = 'active'
       AND expires_at > UTC_TIMESTAMP(3)
     ORDER BY expires_at DESC
     LIMIT 1`,
    [userId],
  );
  return rows[0]?.expires_at ? toDate(rows[0].expires_at) : null;
}

interface ActiveSubscriptionRow extends RowDataPacket {
  plan_key: string;
  expires_at: Date | string;
}

export type ActiveSubscription = {
  planKey: string;
  expiresAt: Date;
};

/**
 * The plan the user is on right now (membership tier "premium"), or null.
 *
 * Only a plan that has already started counts: invite-a-friend gift days are
 * queued after the free trial (`starts_at` in the future) and must not show
 * Premium before then. `expiresAt` is the end of the whole chain, including
 * plans queued after the current one (purchases and gifts stack end to end).
 */
export async function getActiveSubscription(
  userId: UserId,
): Promise<ActiveSubscription | null> {
  const [rows] = await pool.query<ActiveSubscriptionRow[]>(
    `SELECT
       cur.plan_key,
       (
         SELECT MAX(chain.expires_at)
         FROM user_subscriptions chain
         WHERE chain.user_id = cur.user_id
           AND chain.status = 'active'
           AND chain.expires_at > UTC_TIMESTAMP(3)
       ) AS expires_at
     FROM user_subscriptions cur
     WHERE cur.user_id = ?
       AND cur.status = 'active'
       AND cur.starts_at <= UTC_TIMESTAMP(3)
       AND cur.expires_at > UTC_TIMESTAMP(3)
     ORDER BY cur.expires_at DESC
     LIMIT 1`,
    [userId],
  );
  const row = rows[0];
  if (!row?.expires_at) return null;
  return { planKey: row.plan_key, expiresAt: toDate(row.expires_at) };
}

export async function activateUserSubscription(
  params: {
    userId: UserId;
    planKey: BitpayPlanKey;
    idTrans: number;
    getId: number;
  },
  db: DbExecutor = pool,
): Promise<{ subscriptionId: string; expiresAt: Date }> {
  const [existingRows] = await db.query<ExistingTransRow[]>(
    `SELECT id FROM user_subscriptions WHERE bitpay_trans_id = ? LIMIT 1`,
    [params.idTrans],
  );
  if (existingRows[0]) {
    const [row] = await db.query<SubscriptionExpiryRow[]>(
      `SELECT expires_at FROM user_subscriptions WHERE id = ? LIMIT 1`,
      [existingRows[0].id],
    );
    return {
      subscriptionId: existingRows[0].id,
      expiresAt: row[0]?.expires_at ? toDate(row[0].expires_at) : new Date(),
    };
  }

  const currentExpiry = await getActiveSubscriptionExpiresAt(params.userId, db);
  const now = new Date();
  const base =
    currentExpiry && toDate(currentExpiry).getTime() > now.getTime()
      ? toDate(currentExpiry)
      : now;
  const expiresAt = new Date(base.getTime() + getPlanDurationMs(params.planKey));

  const subscriptionId = randomUUID();
  await db.query<ResultSetHeader>(
    `INSERT INTO user_subscriptions (
      id, user_id, plan_key, status, starts_at, expires_at,
      bitpay_trans_id, bitpay_get_id
    ) VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
    [
      subscriptionId,
      params.userId,
      params.planKey,
      base,
      expiresAt,
      params.idTrans,
      params.getId,
    ],
  );

  return { subscriptionId, expiresAt };
}

/**
 * Admin grant: extend the user's active expiry (if any) and activate the
 * chosen plan for the duration.
 *
 * Inserts a normal `user_subscriptions` row, but marks it as `source='admin'`
 * so we can distinguish it from BitPay-created rows.
 */
export async function adminGrantUserSubscription(params: {
  userId: UserId;
  planKey: BitpayPlanKey;
}): Promise<Date> {
  const currentExpiry = await getActiveSubscriptionExpiresAt(params.userId);
  const now = new Date();
  const base =
    currentExpiry && toDate(currentExpiry).getTime() > now.getTime()
      ? toDate(currentExpiry)
      : now;
  const expiresAt = new Date(base.getTime() + getPlanDurationMs(params.planKey));

  const id = randomUUID();
  try {
    await pool.query<ResultSetHeader>(
      `
      INSERT INTO user_subscriptions (
        id, user_id, plan_key, status, starts_at, expires_at,
        source
      ) VALUES (?, ?, ?, 'active', ?, ?, 'admin')
      `,
      [id, params.userId, params.planKey, base, expiresAt],
    );
  } catch (error) {
    if (!isMissingSourceColumnError(error)) {
      throw error;
    }

    // Backward compatibility while the DB migration has not been applied yet.
    await pool.query<ResultSetHeader>(
      `
      INSERT INTO user_subscriptions (
        id, user_id, plan_key, status, starts_at, expires_at
      ) VALUES (?, ?, ?, 'active', ?, ?)
      `,
      [id, params.userId, params.planKey, base, expiresAt],
    );
  }

  return expiresAt;
}

/**
 * Activates a plan paid entirely by a 100% discount code. Extends the
 * current expiry like a purchase. Must run inside the redemption transaction.
 */
export async function grantDiscountSubscription(
  params: { userId: UserId; planKey: BitpayPlanKey },
  db: DbExecutor,
): Promise<{ subscriptionId: string; expiresAt: Date }> {
  const currentExpiry = await getActiveSubscriptionExpiresAt(params.userId, db);
  const now = new Date();
  const base =
    currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
  const expiresAt = new Date(base.getTime() + getPlanDurationMs(params.planKey));
  const subscriptionId = randomUUID();

  await db.query<ResultSetHeader>(
    `INSERT INTO user_subscriptions (
      id, user_id, plan_key, status, source, starts_at, expires_at
    ) VALUES (?, ?, ?, 'active', 'discount', ?, ?)`,
    [subscriptionId, params.userId, params.planKey, base, expiresAt],
  );
  return { subscriptionId, expiresAt };
}

/**
 * Activates a plan bought through Cafe Bazaar in-app billing. Extends the
 * current expiry like a BitPay purchase. Must run inside the transaction
 * that marks the order paid.
 */
export async function grantBazaarSubscription(
  params: { userId: UserId; planKey: BitpayPlanKey },
  db: DbExecutor,
): Promise<{ subscriptionId: string; expiresAt: Date }> {
  const currentExpiry = await getActiveSubscriptionExpiresAt(params.userId, db);
  const now = new Date();
  const base =
    currentExpiry && currentExpiry.getTime() > now.getTime() ? currentExpiry : now;
  const expiresAt = new Date(base.getTime() + getPlanDurationMs(params.planKey));
  const subscriptionId = randomUUID();

  await db.query<ResultSetHeader>(
    `INSERT INTO user_subscriptions (
      id, user_id, plan_key, status, source, starts_at, expires_at
    ) VALUES (?, ?, ?, 'active', 'bazaar', ?, ?)`,
    [subscriptionId, params.userId, params.planKey, base, expiresAt],
  );
  return { subscriptionId, expiresAt };
}

export const ADMIN_EXTEND_MAX_DAYS = 3650;

/**
 * Admin: push the latest active subscription's expiry out by `days`.
 * Returns the new expiry, or null when the user has no active plan.
 */
export async function adminExtendActiveSubscription(params: {
  userId: UserId;
  days: number;
}): Promise<{ subscriptionId: string; expiresAt: Date } | null> {
  if (!Number.isInteger(params.days) || params.days < 1 || params.days > ADMIN_EXTEND_MAX_DAYS) {
    throw new Error(`days must be an integer between 1 and ${ADMIN_EXTEND_MAX_DAYS}`);
  }
  const [rows] = await pool.query<(RowDataPacket & { id: string; expires_at: Date | string })[]>(
    `SELECT id, expires_at
     FROM user_subscriptions
     WHERE user_id = ?
       AND status = 'active'
       AND expires_at > UTC_TIMESTAMP(3)
     ORDER BY expires_at DESC
     LIMIT 1`,
    [params.userId],
  );
  const row = rows[0];
  if (!row) return null;
  const expiresAt = new Date(
    toDate(row.expires_at).getTime() + params.days * 24 * 60 * 60 * 1000,
  );
  await pool.query<ResultSetHeader>(
    `UPDATE user_subscriptions SET expires_at = ? WHERE id = ?`,
    [expiresAt, row.id],
  );
  return { subscriptionId: row.id, expiresAt };
}

/**
 * Admin: cancel every currently active subscription. Returns how many rows
 * changed (0 when there was no active plan).
 */
export async function adminCancelActiveSubscriptions(
  userId: UserId,
): Promise<number> {
  const [result] = await pool.query<ResultSetHeader>(
    `UPDATE user_subscriptions
     SET status = 'cancelled'
     WHERE user_id = ?
       AND status = 'active'
       AND expires_at > UTC_TIMESTAMP(3)`,
    [userId],
  );
  return result.affectedRows;
}

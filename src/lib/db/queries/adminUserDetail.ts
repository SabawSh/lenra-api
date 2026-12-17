/**
 * Read-only queries behind the admin user profile (`GET /api/admin/users/:id`).
 * Everything comes from data the app already stores; there is no tracker.
 */
import { pool } from "@/lib/db/connection";
import {
  isMissingTableError,
  listAdminAuditForUser,
  type AdminAuditEntry,
} from "@/lib/db/queries/adminAuditLog";
import { getUserById, type User } from "@/lib/db/queries/users";
import {
  listClientErrorsForUser,
  type UserClientError,
} from "@/lib/db/queries/clientErrors";
import {
  getUserAcquisition,
  type AdminUserAcquisition,
} from "@/lib/db/queries/userAcquisition";
import {
  listFrictionClipsForUser,
  type AdminFrictionClip,
} from "@/lib/db/queries/learningFrictionEvents";
import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import { getUserMembership, type Membership } from "@/lib/payments/access";
import {
  TIMELINE_PAGE_SIZE,
  mergeTimeline,
  type AdminTimelineItem,
  type AdminTimelinePage,
} from "@/lib/admin/userTimeline";
import type { UserId } from "@/types/schema";
import type { RowDataPacket } from "mysql2/promise";

const ACTIVITY_DAYS = 60;

export type AdminUserDetail = {
  identity: {
    id: string;
    name: string | null;
    username: string | null;
    email: string | null;
    phone: string | null;
    avatarUrl: string | null;
    createdAt: Date;
    lastActive: Date | null;
    onboardingCompletedAt: Date | null;
    englishLevel: string | null;
    overallSkill: number | null;
    legalVersion: string | null;
    dailyGoalMinutes: number;
    isAdmin: boolean;
    isExplicitAdmin: boolean;
    suspendedAt: Date | null;
    authMethods: Array<{
      provider: "google" | "phone";
      email: string | null;
      phone: string | null;
      verifiedAt: Date | null;
      createdAt: Date;
    }>;
  };
  /** Signup source (`user_acquisition`); null for older accounts. */
  acquisition: AdminUserAcquisition | null;
  learning: {
    xp: number;
    level: number;
    streakCurrent: number;
    streakBest: number;
    totalLearningTimeMs: number;
    partsAttempted: number;
    partsCompleted: number;
    averageAccuracy: number | null;
    voiceParts: number;
    dragParts: number;
    lastAttemptAt: Date | null;
  };
  activity: Array<{ day: string; minutes: number; xp: number }>;
  watching: Array<{
    videoId: string;
    videoName: string;
    videoType: string | null;
    episodeTitle: string | null;
    seasonNum: number | null;
    episodeNum: number | null;
    resumeSection: number | null;
    resumePart: number | null;
    highestUnlockedSection: number | null;
    updatedAt: Date;
  }>;
  vocabulary: {
    byState: Record<"new" | "learning" | "review" | "mastered", number>;
    total: number;
    flashcards: number;
  };
  billing: {
    membership: Membership;
    subscriptions: Array<{
      id: string;
      planKey: string;
      status: string;
      source: string | null;
      startsAt: Date;
      expiresAt: Date;
      createdAt: Date;
    }>;
    orders: Array<{
      id: string;
      planKey: string;
      provider: string;
      status: string;
      listAmountRial: number;
      discountAmountRial: number;
      amountRial: number;
      discountCode: string | null;
      paidAt: Date | null;
      createdAt: Date;
    }>;
  };
  devices: {
    push: Array<{
      id: number;
      platform: string | null;
      userAgent: string | null;
      createdAt: Date;
      lastSeenAt: Date | null;
    }>;
    notificationSettings: {
      pushEnabled: boolean;
      reviewReminders: boolean;
      streakReminders: boolean;
      marketing: boolean;
    } | null;
  };
  bugReports: Array<{
    id: number;
    category: string;
    status: string | null;
    message: string | null;
    pageUrl: string | null;
    createdAt: Date;
  }>;
  /** Browser / app errors (`client_errors`), newest first. */
  clientErrors: UserClientError[];
  /** Clips the learner struggled on (`learning_friction_events`, 90 days). */
  frictionClips: AdminFrictionClip[];
  adminActions: AdminAuditEntry[];
  timeline: AdminTimelinePage;
};

/** Optional tables (newer migrations) resolve to `fallback` when missing. */
async function optional<T>(query: Promise<T>, fallback: T): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if (isMissingTableError(error)) return fallback;
    throw error;
  }
}

async function rows<T extends RowDataPacket>(
  sql: string,
  params: unknown[],
): Promise<T[]> {
  const [result] = await pool.query<T[]>(sql, params);
  return result;
}

function dayKeyUtc(daysAgo: number, now = new Date()): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

function iso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function rialToToman(rial: number): string {
  return `${Math.round(rial / 10).toLocaleString("en-US")} toman`;
}

/** SQL fragment: human clip label from parts → episodes → seasons → videos. */
const CLIP_JOIN = `
  LEFT JOIN parts p ON p.id = upp.part_id
  LEFT JOIN episodes e ON e.id = p.episode_id
  LEFT JOIN seasons s ON s.id = e.season_id
  LEFT JOIN videos v ON v.id = s.video_id
`;

function clipLabel(row: {
  video_name: string | null;
  video_type: string | null;
  season_num: number | null;
  episode_num: number | null;
  episode_title: string | null;
}): string {
  const name = row.video_name ?? "Unknown title";
  if (row.video_type === "series" && row.season_num != null && row.episode_num != null) {
    return `${name} S${row.season_num}E${row.episode_num}`;
  }
  return name;
}

export async function getAdminUserTimeline(
  userId: UserId,
  before: Date | null,
  limit = TIMELINE_PAGE_SIZE,
): Promise<AdminTimelinePage> {
  const cursor = before ?? new Date(Date.now() + 60_000);
  const take = limit + 1;

  type ClipRow = RowDataPacket & {
    id: number;
    at: Date;
    video_name: string | null;
    video_type: string | null;
    season_num: number | null;
    episode_num: number | null;
    episode_title: string | null;
    accuracy: number | null;
    attempts: number;
    mode: string | null;
    xp_earned: number;
    section_index: number | null;
  };

  const clipSelect = (tsColumn: string, extraWhere: string) => `
    SELECT
      upp.id, upp.${tsColumn} AS \`at\`, upp.accuracy, upp.attempts,
      upp.last_sentence_input_mode AS mode, upp.xp_earned,
      upp.session_section_index AS section_index,
      v.name AS video_name, v.type AS video_type,
      s.season_num, e.episode_num, e.title AS episode_title
    FROM user_part_progress upp
    ${CLIP_JOIN}
    WHERE upp.user_id = ? AND upp.${tsColumn} IS NOT NULL
      AND upp.${tsColumn} < ? ${extraWhere}
    ORDER BY upp.${tsColumn} DESC
    LIMIT ?
  `;

  const clipDetail = (row: ClipRow) =>
    [
      row.section_index != null ? `section ${row.section_index}` : null,
      row.accuracy != null ? `${Math.round(Number(row.accuracy))}% accuracy` : null,
      row.mode ? `${row.mode}` : null,
      row.attempts > 1 ? `${row.attempts} attempts` : null,
      row.xp_earned > 0 ? `+${row.xp_earned} XP` : null,
    ]
      .filter(Boolean)
      .join(" · ") || null;

  const [completed, attempted, payments, subs, words, flashcards, levels, bugs] =
    await Promise.all([
      rows<ClipRow>(clipSelect("completed_at", ""), [userId, cursor, take]),
      // Last attempt, only when it is not the completion itself.
      rows<ClipRow>(
        clipSelect(
          "last_attempt_at",
          "AND (upp.completed_at IS NULL OR upp.last_attempt_at > upp.completed_at)",
        ),
        [userId, cursor, take],
      ),
      optional(
        rows<
          RowDataPacket & {
            id: string;
            at: Date;
            plan_key: string;
            status: string;
            amount_rial: number;
            discount_code: string | null;
          }
        >(
          `
            SELECT id, COALESCE(paid_at, created_at) AS \`at\`, plan_key, status,
              amount_rial, discount_code
            FROM payment_orders
            WHERE user_id = ? AND COALESCE(paid_at, created_at) < ?
            ORDER BY \`at\` DESC
            LIMIT ?
          `,
          [userId, cursor, take],
        ),
        [],
      ),
      optional(
        rows<
          RowDataPacket & {
            id: string;
            at: Date;
            plan_key: string;
            status: string;
            source: string | null;
            expires_at: Date;
          }
        >(
          `
            SELECT id, created_at AS \`at\`, plan_key, status, source, expires_at
            FROM user_subscriptions
            WHERE user_id = ? AND created_at < ?
            ORDER BY created_at DESC
            LIMIT ?
          `,
          [userId, cursor, take],
        ),
        [],
      ),
      rows<RowDataPacket & { id: number; at: Date; lemma: string | null }>(
        `
          SELECT uv.id, uv.added_at AS \`at\`, de.lemma
          FROM user_vocabulary uv
          LEFT JOIN dictionary_entries de ON de.id = uv.dictionary_entry_id
          WHERE uv.user_id = ? AND uv.added_at < ?
          ORDER BY uv.added_at DESC
          LIMIT ?
        `,
        [userId, cursor, take],
      ),
      optional(
        rows<RowDataPacket & { id: string; at: Date; word: string; source: string }>(
          `
            SELECT id, created_at AS \`at\`, word, source
            FROM personal_flashcards
            WHERE user_id = ? AND created_at < ?
            ORDER BY created_at DESC
            LIMIT ?
          `,
          [userId, cursor, take],
        ),
        [],
      ),
      optional(
        rows<
          RowDataPacket & {
            id: number;
            at: Date;
            previous_level: string;
            new_level: string;
            decision: string;
            reason: string;
          }
        >(
          `
            SELECT id, created_at AS \`at\`, previous_level, new_level, decision, reason
            FROM adaptive_teacher_events
            WHERE user_id = ? AND decision <> 'KEEP' AND created_at < ?
            ORDER BY created_at DESC
            LIMIT ?
          `,
          [userId, cursor, take],
        ),
        [],
      ),
      optional(
        rows<RowDataPacket & { id: number; at: Date; category: string; message: string | null }>(
          `
            SELECT id, created_at AS \`at\`, category, message
            FROM learning_bug_reports
            WHERE user_id = ? AND created_at < ?
            ORDER BY created_at DESC
            LIMIT ?
          `,
          [userId, cursor, take],
        ),
        [],
      ),
    ]);

  const sources: AdminTimelineItem[][] = [
    completed.map((r) => ({
      kind: "part_completed" as const,
      at: iso(r.at),
      title: `Completed a clip in ${clipLabel(r)}`,
      detail: clipDetail(r),
      key: `pc:${r.id}`,
    })),
    attempted.map((r) => ({
      kind: "part_attempted" as const,
      at: iso(r.at),
      title: `Practiced a clip in ${clipLabel(r)}`,
      detail: clipDetail(r),
      key: `pa:${r.id}`,
    })),
    payments.map((r) => ({
      kind: "payment" as const,
      at: iso(r.at),
      title: `Payment ${r.status}: ${r.plan_key}`,
      detail:
        [rialToToman(Number(r.amount_rial)), r.discount_code ? `code ${r.discount_code}` : null]
          .filter(Boolean)
          .join(" · ") || null,
      key: `po:${r.id}`,
    })),
    subs.map((r) => ({
      kind: "subscription" as const,
      at: iso(r.at),
      title: `Plan ${r.plan_key} added (${r.source ?? "bitpay"})`,
      detail: `${r.status}, until ${iso(r.expires_at).slice(0, 10)}`,
      key: `us:${r.id}`,
    })),
    words.map((r) => ({
      kind: "word_added" as const,
      at: iso(r.at),
      title: `Added a word: ${r.lemma ?? "unknown"}`,
      detail: null,
      key: `uv:${r.id}`,
    })),
    flashcards.map((r) => ({
      kind: "flashcard_created" as const,
      at: iso(r.at),
      title: `Created a flashcard: ${r.word}`,
      detail: r.source,
      key: `pf:${r.id}`,
    })),
    levels.map((r) => ({
      kind: "level_change" as const,
      at: iso(r.at),
      title: `Level ${r.decision === "UPGRADE" ? "up" : "down"}: ${r.previous_level} → ${r.new_level}`,
      detail: r.reason,
      key: `at:${r.id}`,
    })),
    bugs.map((r) => ({
      kind: "bug_report" as const,
      at: iso(r.at),
      title: `Reported a ${r.category} problem`,
      detail: r.message ? r.message.slice(0, 160) : null,
      key: `br:${r.id}`,
    })),
  ];

  return mergeTimeline(sources, { limit });
}

export async function getAdminUserDetail(
  userId: UserId,
): Promise<AdminUserDetail | null> {
  const user = await getUserById(userId);
  if (!user) return null;

  const since = dayKeyUtc(ACTIVITY_DAYS - 1);

  type AuthRow = RowDataPacket & {
    provider: "google" | "phone";
    email: string | null;
    phone: string | null;
    verified_at: Date | null;
    created_at: Date;
  };
  type ProgressRow = RowDataPacket & {
    attempted: number;
    completed: number;
    avg_accuracy: number | null;
    voice: number;
    drag: number;
    last_attempt_at: Date | null;
  };
  type DayRow = RowDataPacket & { day_key: string; value: number };
  type WatchingRow = RowDataPacket & {
    video_id: string;
    video_name: string;
    video_type: string | null;
    episode_title: string | null;
    season_num: number | null;
    episode_num: number | null;
    resume_section: number | null;
    resume_part: number | null;
    highest_unlocked_section: number | null;
    updated_at: Date;
  };
  type VocabRow = RowDataPacket & { review_state: string; total: number };
  type SubRow = RowDataPacket & {
    id: string;
    plan_key: string;
    status: string;
    source?: string | null;
    starts_at: Date;
    expires_at: Date;
    created_at: Date;
  };
  type OrderRow = RowDataPacket & {
    id: string;
    plan_key: string;
    provider: string;
    status: string;
    list_amount_rial: number;
    discount_amount_rial: number;
    amount_rial: number;
    discount_code?: string | null;
    paid_at: Date | null;
    created_at: Date;
  };
  type PushRow = RowDataPacket & {
    id: number;
    platform: string | null;
    user_agent: string | null;
    created_at: Date;
    last_seen_at: Date | null;
  };
  type NotifRow = RowDataPacket & {
    push_enabled: number;
    review_reminders: number;
    streak_reminders: number;
    marketing: number;
  };
  type BugRow = RowDataPacket & {
    id: number;
    category: string;
    status?: string | null;
    message: string | null;
    page_url: string | null;
    created_at: Date;
  };

  const [
    authMethods,
    [progress],
    minutesRows,
    xpRows,
    watching,
    vocabRows,
    [flashcardCount],
    subscriptions,
    orders,
    push,
    [notif],
    bugReports,
    clientErrors,
    frictionClips,
    adminActions,
    membership,
    timeline,
    acquisition,
  ] = await Promise.all([
    optional(
      rows<AuthRow>(
        `SELECT provider, email, phone, verified_at, created_at
         FROM user_auth_methods WHERE user_id = ? ORDER BY created_at ASC`,
        [userId],
      ),
      [],
    ),
    rows<ProgressRow>(
      `
        SELECT
          COUNT(*) AS attempted,
          SUM(completed_at IS NOT NULL) AS completed,
          AVG(accuracy) AS avg_accuracy,
          SUM(last_sentence_input_mode = 'voice') AS voice,
          SUM(last_sentence_input_mode = 'drag') AS drag,
          MAX(last_attempt_at) AS last_attempt_at
        FROM user_part_progress
        WHERE user_id = ?
      `,
      [userId],
    ),
    rows<DayRow>(
      `SELECT day_key, learning_time_ms AS value FROM user_daily_learning_time
       WHERE user_id = ? AND day_key >= ?`,
      [userId, since],
    ),
    rows<DayRow>(
      `SELECT day_key, xp AS value FROM user_daily_xp
       WHERE user_id = ? AND day_key >= ?`,
      [userId, since],
    ),
    rows<WatchingRow>(
      `
        SELECT
          r.video_id, v.name AS video_name, v.type AS video_type,
          e.title AS episode_title, s.season_num, e.episode_num,
          r.resume_section, r.resume_part, r.highest_unlocked_section,
          GREATEST(r.updated_at, COALESCE(ls.updated_at, r.updated_at)) AS updated_at
        FROM user_learning_resume r
        JOIN videos v ON v.id = r.video_id
        LEFT JOIN user_video_last_seen ls
          ON ls.user_id = r.user_id AND ls.video_id = r.video_id
        LEFT JOIN episodes e ON e.id = COALESCE(ls.episode_id, r.episode_id)
        LEFT JOIN seasons s ON s.id = COALESCE(ls.season_id, r.season_id)
        WHERE r.user_id = ?
        ORDER BY updated_at DESC
        LIMIT 10
      `,
      [userId],
    ),
    rows<VocabRow>(
      `SELECT review_state, COUNT(*) AS total FROM user_vocabulary
       WHERE user_id = ? GROUP BY review_state`,
      [userId],
    ),
    optional(
      rows<RowDataPacket & { total: number }>(
        `SELECT COUNT(*) AS total FROM personal_flashcards
         WHERE user_id = ? AND status = 'saved'`,
        [userId],
      ),
      [] as Array<RowDataPacket & { total: number }>,
    ),
    rows<SubRow>(
      `SELECT * FROM user_subscriptions WHERE user_id = ? ORDER BY created_at DESC`,
      [userId],
    ),
    optional(
      rows<OrderRow>(
        `SELECT * FROM payment_orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 100`,
        [userId],
      ),
      [],
    ),
    optional(
      rows<PushRow>(
        `SELECT id, platform, user_agent, created_at, last_seen_at
         FROM push_subscriptions WHERE user_id = ?
         ORDER BY COALESCE(last_seen_at, created_at) DESC`,
        [userId],
      ),
      [],
    ),
    optional(
      rows<NotifRow>(
        `SELECT push_enabled, review_reminders, streak_reminders, marketing
         FROM user_notification_settings WHERE user_id = ?`,
        [userId],
      ),
      [] as NotifRow[],
    ),
    optional(
      rows<BugRow>(
        `SELECT * FROM learning_bug_reports WHERE user_id = ?
         ORDER BY created_at DESC LIMIT 50`,
        [userId],
      ),
      [],
    ),
    optional(listClientErrorsForUser(userId, 50), [] as UserClientError[]),
    optional(listFrictionClipsForUser(userId), [] as AdminFrictionClip[]),
    listAdminAuditForUser(userId),
    getUserMembership(user),
    getAdminUserTimeline(userId, null),
    optional(getUserAcquisition(userId), null),
  ]);

  const minutesByDay = new Map(
    minutesRows.map((r) => [String(r.day_key), Number(r.value)]),
  );
  const xpByDay = new Map(xpRows.map((r) => [String(r.day_key), Number(r.value)]));
  const activity: AdminUserDetail["activity"] = [];
  for (let i = ACTIVITY_DAYS - 1; i >= 0; i--) {
    const day = dayKeyUtc(i);
    activity.push({
      day,
      minutes: Math.round((minutesByDay.get(day) ?? 0) / 60000),
      xp: xpByDay.get(day) ?? 0,
    });
  }

  const byState = { new: 0, learning: 0, review: 0, mastered: 0 };
  for (const row of vocabRows) {
    if (row.review_state in byState) {
      byState[row.review_state as keyof typeof byState] = Number(row.total);
    }
  }

  return {
    identity: identityOf(user, authMethods),
    acquisition,
    learning: {
      xp: user.xp,
      level: user.level,
      streakCurrent: user.learningStreakCurrent,
      streakBest: user.learningStreakBest,
      totalLearningTimeMs: user.totalLearningTimeMs,
      partsAttempted: Number(progress?.attempted ?? 0),
      partsCompleted: Number(progress?.completed ?? 0),
      averageAccuracy:
        progress?.avg_accuracy != null ? Number(progress.avg_accuracy) : null,
      voiceParts: Number(progress?.voice ?? 0),
      dragParts: Number(progress?.drag ?? 0),
      lastAttemptAt: progress?.last_attempt_at ?? null,
    },
    activity,
    watching: watching.map((r) => ({
      videoId: r.video_id,
      videoName: r.video_name,
      videoType: r.video_type,
      episodeTitle: r.episode_title,
      seasonNum: r.season_num,
      episodeNum: r.episode_num,
      resumeSection: r.resume_section,
      resumePart: r.resume_part,
      highestUnlockedSection: r.highest_unlocked_section,
      updatedAt: r.updated_at,
    })),
    vocabulary: {
      byState,
      total: Object.values(byState).reduce((a, b) => a + b, 0),
      flashcards: Number(flashcardCount?.total ?? 0),
    },
    billing: {
      membership,
      subscriptions: subscriptions.map((r) => ({
        id: r.id,
        planKey: r.plan_key,
        status: r.status,
        source: r.source ?? null,
        startsAt: r.starts_at,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      })),
      orders: orders.map((r) => ({
        id: r.id,
        planKey: r.plan_key,
        provider: r.provider,
        status: r.status,
        listAmountRial: Number(r.list_amount_rial),
        discountAmountRial: Number(r.discount_amount_rial),
        amountRial: Number(r.amount_rial),
        discountCode: r.discount_code ?? null,
        paidAt: r.paid_at,
        createdAt: r.created_at,
      })),
    },
    devices: {
      push: push.map((r) => ({
        id: Number(r.id),
        platform: r.platform,
        userAgent: r.user_agent,
        createdAt: r.created_at,
        lastSeenAt: r.last_seen_at,
      })),
      notificationSettings: notif
        ? {
            pushEnabled: Boolean(notif.push_enabled),
            reviewReminders: Boolean(notif.review_reminders),
            streakReminders: Boolean(notif.streak_reminders),
            marketing: Boolean(notif.marketing),
          }
        : null,
    },
    bugReports: bugReports.map((r) => ({
      id: Number(r.id),
      category: r.category,
      status: r.status ?? null,
      message: r.message,
      pageUrl: r.page_url,
      createdAt: r.created_at,
    })),
    clientErrors,
    frictionClips,
    adminActions,
    timeline,
  };
}

function identityOf(
  user: User,
  authMethods: Array<{
    provider: "google" | "phone";
    email: string | null;
    phone: string | null;
    verified_at: Date | null;
    created_at: Date;
  }>,
): AdminUserDetail["identity"] {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
    lastActive: user.lastActive,
    onboardingCompletedAt: user.onboardingCompletedAt,
    englishLevel: user.englishLevel,
    overallSkill: user.overallSkill,
    legalVersion: user.legalVersion,
    dailyGoalMinutes: user.dailyGoalMinutes,
    isAdmin: isSiteMediaAdmin(user),
    isExplicitAdmin: user.isSiteAdmin,
    suspendedAt: user.suspendedAt,
    authMethods: authMethods.map((m) => ({
      provider: m.provider,
      email: m.email,
      phone: m.phone,
      verifiedAt: m.verified_at,
      createdAt: m.created_at,
    })),
  };
}

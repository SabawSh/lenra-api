import { pool } from "@/lib/db/connection";
import type { RowDataPacket } from "mysql2/promise";

import type { UserId } from "@/types/schema";
export type UserReminderPushCandidate = {
  userId: UserId;
  dueCount: number;
  overdueCount: number;
  nextDueAt: Date | null;
  streakCurrent: number;
};

import { localDateKey } from "@/lib/push/server/reminderTiming";

export { localDateKey };

/**
 * Users with at least one reminder due today (local calendar day)
 * who have push enabled and review reminders on.
 */
export async function listUsersForReviewReminderPush(): Promise<
  UserReminderPushCandidate[]
> {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  type R = RowDataPacket & {
    user_id: UserId;
    due_count: bigint;
    overdue_count: bigint;
    next_due_at: Date | null;
    streak_current: number;
  };

  const [rows] = await pool.execute<R[]>(
    `
    SELECT
      u.id AS user_id,
      COUNT(ur.id) AS due_count,
      SUM(CASE WHEN ur.due_at < ? THEN 1 ELSE 0 END) AS overdue_count,
      MIN(ur.due_at) AS next_due_at,
      u.learning_streak_current AS streak_current
    FROM users u
    INNER JOIN user_notification_settings uns ON uns.user_id = u.id
    INNER JOIN user_reminders ur ON ur.user_id = u.id
    WHERE uns.push_enabled = 1
      AND uns.review_reminders = 1
      AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = u.id)
      AND ur.due_at >= ? AND ur.due_at < ?
    GROUP BY u.id, u.learning_streak_current
    HAVING due_count > 0
    `,
    [now, start, end],
  );

  return rows.map((r) => ({
    userId: r.user_id,
    dueCount: Number(r.due_count),
    overdueCount: Number(r.overdue_count),
    nextDueAt: r.next_due_at,
    streakCurrent: Number(r.streak_current),
  }));
}

/**
 * Users who turned on the daily practice reminder (`streak_reminders`) and have
 * not practised today (no learning time and no XP on today's local day key).
 * Includes new learners with no streak yet.
 */
export async function listUsersForDailyPracticePush(): Promise<
  Array<{ userId: UserId; streakCurrent: number; dailyGoalMinutes: number }>
> {
  const todayKey = localDateKey();

  type R = RowDataPacket & {
    user_id: UserId;
    streak_current: number;
    daily_goal_minutes: number | null;
  };

  const [rows] = await pool.execute<R[]>(
    `
    SELECT u.id AS user_id, u.learning_streak_current AS streak_current,
           u.daily_goal_minutes
    FROM users u
    INNER JOIN user_notification_settings uns ON uns.user_id = u.id
    WHERE uns.push_enabled = 1
      AND uns.streak_reminders = 1
      AND EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = u.id)
      AND NOT EXISTS (
        SELECT 1 FROM user_daily_learning_time t
        WHERE t.user_id = u.id AND t.day_key = ? AND t.learning_time_ms > 0
      )
      AND NOT EXISTS (
        SELECT 1 FROM user_daily_xp x
        WHERE x.user_id = u.id AND x.day_key = ? AND x.xp > 0
      )
    `,
    [todayKey, todayKey],
  );

  return rows.map((r) => ({
    userId: r.user_id,
    streakCurrent: Number(r.streak_current ?? 0),
    dailyGoalMinutes: Number(r.daily_goal_minutes ?? 0),
  }));
}

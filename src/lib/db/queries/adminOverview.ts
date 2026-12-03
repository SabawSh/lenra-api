import { pool } from "@/lib/db/connection";
import {
  getSignupSourcesReport,
  type AdminSignupSourceRow,
} from "@/lib/db/queries/userAcquisition";
import type { RowDataPacket } from "mysql2/promise";

/**
 * Admin Overview numbers.
 *
 * Two kinds of "active":
 * - **Visitors**: `users.last_active` (bumped on every signed-in API request,
 *   throttled to 5 min). Only the latest visit is stored, so this works for
 *   "active in the last N days" counts but NOT for a per-day history.
 * - **Learners**: `user_daily_learning_time` / `user_daily_xp`, one row per
 *   user per day, so per-day counts are exact. Their `day_key` is the
 *   learner's local calendar day (YYYY-MM-DD).
 */

export type AdminOverviewKpis = {
  totalUsers: number;
  newUsers7d: number;
  /** Visited (any signed-in request) in the last 24h / 7d / 30d. */
  activeUsers1d: number;
  activeUsers7d: number;
  activeUsers30d: number;
  /** Studied (learning time or XP) today / last 7 / last 30 calendar days. */
  learners1d: number;
  learners7d: number;
  learners30d: number;
  /** Total study minutes over the last 7 calendar days. */
  studyMinutes7d: number;
  activePaidUsers: number;
  trialUsers: number;
};

export type AdminUsersSeriesRow = {
  day: string;
  newUsers: number;
  /** Distinct users who studied on this day. */
  learners: number;
  /** Total study minutes across all users on this day. */
  studyMinutes: number;
};

export type AdminPlanBreakdownRow = {
  planKey: string;
  users: number;
};

export type AdminOverviewData = {
  kpis: AdminOverviewKpis;
  usersSeries: AdminUsersSeriesRow[];
  planBreakdown: AdminPlanBreakdownRow[];
  /** Signups of the last 90 days by source; null until the migration runs. */
  signupSources: AdminSignupSourceRow[] | null;
};

const SERIES_DAYS = 30;

function utcDayKey(daysAgo: number, now = new Date()): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

/** Users with learning time or XP on a day (subquery over both daily tables). */
const LEARNER_DAYS_SQL = `
  SELECT user_id, day_key FROM user_daily_learning_time
  WHERE learning_time_ms > 0 AND day_key >= ?
  UNION
  SELECT user_id, day_key FROM user_daily_xp
  WHERE xp > 0 AND day_key >= ?
`;

export async function getAdminOverviewData(): Promise<AdminOverviewData> {
  const now = new Date();
  // Local day keys can run up to ~14h ahead of UTC, so "today" starts at the
  // UTC day key; the lower bounds are inclusive.
  const since1 = utcDayKey(0, now);
  const since7 = utcDayKey(6, now);
  const since30 = utcDayKey(SERIES_DAYS - 1, now);

  type KpiRow = RowDataPacket & {
    total_users: number;
    new_users_7d: number;
    active_users_1d: number;
    active_users_7d: number;
    active_users_30d: number;
    active_paid_users: number;
    trial_users: number;
  };

  type LearnerKpiRow = RowDataPacket & {
    learners_1d: number | null;
    learners_7d: number | null;
    learners_30d: number | null;
  };

  type MinutesKpiRow = RowDataPacket & { study_ms_7d: number | null };

  type DayCountRow = RowDataPacket & { day_key: string; total: number };

  type PlanRow = RowDataPacket & {
    plan_key: string | null;
    users: number;
  };

  const [
    [kpiRows],
    [learnerKpiRows],
    [minutesKpiRows],
    [newUsersRows],
    [learnerRows],
    [minutesRows],
    [planRows],
    signupSources,
  ] = await Promise.all([
    pool.query<KpiRow[]>(
      `
        SELECT
          (SELECT COUNT(*) FROM users) AS total_users,
          (
            SELECT COUNT(*) FROM users
            WHERE created_at >= UTC_TIMESTAMP() - INTERVAL 7 DAY
          ) AS new_users_7d,
          (
            SELECT COUNT(*) FROM users
            WHERE last_active >= UTC_TIMESTAMP() - INTERVAL 1 DAY
          ) AS active_users_1d,
          (
            SELECT COUNT(*) FROM users
            WHERE last_active >= UTC_TIMESTAMP() - INTERVAL 7 DAY
          ) AS active_users_7d,
          (
            SELECT COUNT(*) FROM users
            WHERE last_active >= UTC_TIMESTAMP() - INTERVAL 30 DAY
          ) AS active_users_30d,
          (
            SELECT COUNT(DISTINCT us.user_id)
            FROM user_subscriptions us
            WHERE us.status = 'active'
              AND us.expires_at > UTC_TIMESTAMP(3)
              AND us.source <> 'referral'
          ) AS active_paid_users,
          (
            SELECT COUNT(*)
            FROM users u
            WHERE u.created_at >= UTC_TIMESTAMP() - INTERVAL 30 DAY
              AND NOT EXISTS (
                SELECT 1
                FROM user_subscriptions us
                WHERE us.user_id = u.id
                  AND us.status = 'active'
                  AND us.expires_at > UTC_TIMESTAMP(3)
                  AND us.source <> 'referral'
              )
          ) AS trial_users
      `,
    ),
    pool.query<LearnerKpiRow[]>(
      `
        SELECT
          COUNT(DISTINCT CASE WHEN d.day_key >= ? THEN d.user_id END) AS learners_1d,
          COUNT(DISTINCT CASE WHEN d.day_key >= ? THEN d.user_id END) AS learners_7d,
          COUNT(DISTINCT d.user_id) AS learners_30d
        FROM (${LEARNER_DAYS_SQL}) d
      `,
      [since1, since7, since30, since30],
    ),
    pool.query<MinutesKpiRow[]>(
      `
        SELECT SUM(learning_time_ms) AS study_ms_7d
        FROM user_daily_learning_time
        WHERE day_key >= ?
      `,
      [since7],
    ),
    pool.query<DayCountRow[]>(
      `
        SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day_key, COUNT(*) AS total
        FROM users
        WHERE created_at >= ?
        GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')
      `,
      [`${since30} 00:00:00`],
    ),
    pool.query<DayCountRow[]>(
      `
        SELECT d.day_key, COUNT(DISTINCT d.user_id) AS total
        FROM (${LEARNER_DAYS_SQL}) d
        GROUP BY d.day_key
      `,
      [since30, since30],
    ),
    pool.query<DayCountRow[]>(
      `
        SELECT day_key, SUM(learning_time_ms) AS total
        FROM user_daily_learning_time
        WHERE day_key >= ?
        GROUP BY day_key
      `,
      [since30],
    ),
    pool.query<PlanRow[]>(
      `
        SELECT plan_key, COUNT(DISTINCT user_id) AS users
        FROM user_subscriptions
        WHERE status = 'active'
          AND expires_at > UTC_TIMESTAMP(3)
        GROUP BY plan_key
        ORDER BY users DESC, plan_key ASC
      `,
    ),
    getSignupSourcesReport().catch((err: unknown) => {
      console.error(
        "[admin overview] signup sources",
        err instanceof Error ? err.message : String(err),
      );
      return null;
    }),
  ]);

  const byDay = (rows: DayCountRow[]) =>
    new Map(rows.map((row) => [String(row.day_key), Number(row.total)]));
  const newUsersByDay = byDay(newUsersRows);
  const learnersByDay = byDay(learnerRows);
  const studyMsByDay = byDay(minutesRows);

  const usersSeries: AdminUsersSeriesRow[] = [];
  for (let i = SERIES_DAYS - 1; i >= 0; i--) {
    const day = utcDayKey(i, now);
    usersSeries.push({
      day,
      newUsers: newUsersByDay.get(day) ?? 0,
      learners: learnersByDay.get(day) ?? 0,
      studyMinutes: Math.round((studyMsByDay.get(day) ?? 0) / 60000),
    });
  }

  const kpi = kpiRows[0];
  const learnerKpi = learnerKpiRows[0];

  return {
    kpis: {
      totalUsers: Number(kpi?.total_users ?? 0),
      newUsers7d: Number(kpi?.new_users_7d ?? 0),
      activeUsers1d: Number(kpi?.active_users_1d ?? 0),
      activeUsers7d: Number(kpi?.active_users_7d ?? 0),
      activeUsers30d: Number(kpi?.active_users_30d ?? 0),
      learners1d: Number(learnerKpi?.learners_1d ?? 0),
      learners7d: Number(learnerKpi?.learners_7d ?? 0),
      learners30d: Number(learnerKpi?.learners_30d ?? 0),
      studyMinutes7d: Math.round(Number(minutesKpiRows[0]?.study_ms_7d ?? 0) / 60000),
      activePaidUsers: Number(kpi?.active_paid_users ?? 0),
      trialUsers: Number(kpi?.trial_users ?? 0),
    },
    usersSeries,
    planBreakdown: planRows.map((row) => ({
      planKey: row.plan_key ?? "unknown",
      users: Number(row.users),
    })),
    signupSources,
  };
}

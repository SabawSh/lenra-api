import { pool } from "@/lib/db/connection";
import type { SignupAttribution } from "@/lib/acquisition/signupAttribution";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

/**
 * `user_acquisition`: one row per account, written when it is created
 * (migration 20261203_user_acquisition.sql). Signup must never fail because of
 * it, so the table is optional: until the migration runs, writes are skipped
 * and the admin report is `null`.
 */

let tableKnownToExist = false;

export async function hasUserAcquisitionTable(): Promise<boolean> {
  // Only a positive answer is cached, so applying the migration takes effect
  // without a restart. Signups are rare enough for the extra lookup.
  if (tableKnownToExist) return true;
  type Row = RowDataPacket & { has_table: number };
  const [rows] = await pool.query<Row[]>(
    `
      SELECT COUNT(*) AS has_table
      FROM information_schema.TABLES
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = 'user_acquisition'
    `,
  );
  tableKnownToExist = Number(rows[0]?.has_table ?? 0) > 0;
  return tableKnownToExist;
}

/** Best effort: logs and returns on any failure. */
export async function recordSignupAttribution(
  userId: string,
  a: SignupAttribution,
): Promise<void> {
  try {
    if (!(await hasUserAcquisitionTable())) return;
    await pool.execute<ResultSetHeader>(
      `
        INSERT IGNORE INTO user_acquisition (
          user_id, channel, platform, signup_method,
          utm_source, utm_medium, utm_campaign, utm_content,
          ref_code, referrer_domain, landing_path, touched_at
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        userId,
        a.channel,
        a.platform,
        a.method,
        a.utmSource,
        a.utmMedium,
        a.utmCampaign,
        a.utmContent,
        a.refCode,
        a.referrerDomain,
        a.landingPath,
        a.touchedAt,
      ],
    );
  } catch (err) {
    console.error(
      "[signup attribution]",
      err instanceof Error ? err.message : String(err),
    );
  }
}

export const SIGNUP_SOURCES_DAYS = 90;

export type AdminSignupSourceRow = {
  channel: string;
  campaign: string | null;
  signups: number;
  /** Studied (learning time or XP) on at least one day. */
  activated: number;
  /** Studied on two or more different days. */
  returned: number;
  /** Has at least one paid (bitpay) subscription. */
  paid: number;
};

/** Signups of the last 90 days by channel and campaign, or null before the migration. */
export async function getSignupSourcesReport(): Promise<
  AdminSignupSourceRow[] | null
> {
  if (!(await hasUserAcquisitionTable())) return null;

  type Row = RowDataPacket & {
    channel: string;
    campaign: string | null;
    signups: number;
    activated: number | null;
    returned: number | null;
    paid: number | null;
  };

  const [rows] = await pool.query<Row[]>(
    `
      SELECT
        a.channel,
        a.utm_campaign AS campaign,
        COUNT(*) AS signups,
        SUM(COALESCE(ld.days, 0) >= 1) AS activated,
        SUM(COALESCE(ld.days, 0) >= 2) AS returned,
        SUM(EXISTS (
          SELECT 1 FROM user_subscriptions us
          WHERE us.user_id = a.user_id AND us.source IN ('bitpay', 'bazaar')
        )) AS paid
      FROM user_acquisition a
      LEFT JOIN (
        SELECT d.user_id, COUNT(DISTINCT d.day_key) AS days
        FROM (
          SELECT user_id, day_key FROM user_daily_learning_time
          WHERE learning_time_ms > 0
          UNION
          SELECT user_id, day_key FROM user_daily_xp
          WHERE xp > 0
        ) d
        WHERE d.user_id IN (
          SELECT user_id FROM user_acquisition
          WHERE created_at >= UTC_TIMESTAMP() - INTERVAL ? DAY
        )
        GROUP BY d.user_id
      ) ld ON ld.user_id = a.user_id
      WHERE a.created_at >= UTC_TIMESTAMP() - INTERVAL ? DAY
      GROUP BY a.channel, a.utm_campaign
      ORDER BY signups DESC, a.channel ASC
      LIMIT 100
    `,
    [SIGNUP_SOURCES_DAYS, SIGNUP_SOURCES_DAYS],
  );

  return rows.map((row) => ({
    channel: String(row.channel),
    campaign: row.campaign == null ? null : String(row.campaign),
    signups: Number(row.signups),
    activated: Number(row.activated ?? 0),
    returned: Number(row.returned ?? 0),
    paid: Number(row.paid ?? 0),
  }));
}

/** Where one account came from, for the admin user profile. */
export type AdminUserAcquisition = {
  channel: string;
  platform: string | null;
  signupMethod: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  refCode: string | null;
  referrerDomain: string | null;
  landingPath: string | null;
  /** First visit that led to the signup (may be earlier than createdAt). */
  touchedAt: Date | null;
  createdAt: Date;
};

/** The account's signup source, or null (no row, or before the migration). */
export async function getUserAcquisition(
  userId: string,
): Promise<AdminUserAcquisition | null> {
  if (!(await hasUserAcquisitionTable())) return null;

  type Row = RowDataPacket & {
    channel: string;
    platform: string | null;
    signup_method: string | null;
    utm_source: string | null;
    utm_medium: string | null;
    utm_campaign: string | null;
    utm_content: string | null;
    ref_code: string | null;
    referrer_domain: string | null;
    landing_path: string | null;
    touched_at: Date | null;
    created_at: Date;
  };

  const [rows] = await pool.query<Row[]>(
    `
      SELECT channel, platform, signup_method, utm_source, utm_medium,
             utm_campaign, utm_content, ref_code, referrer_domain,
             landing_path, touched_at, created_at
      FROM user_acquisition
      WHERE user_id = ?
      LIMIT 1
    `,
    [userId],
  );
  const row = rows[0];
  if (!row) return null;

  return {
    channel: String(row.channel),
    platform: row.platform,
    signupMethod: row.signup_method,
    utmSource: row.utm_source,
    utmMedium: row.utm_medium,
    utmCampaign: row.utm_campaign,
    utmContent: row.utm_content,
    refCode: row.ref_code,
    referrerDomain: row.referrer_domain,
    landingPath: row.landing_path,
    touchedAt: row.touched_at,
    createdAt: row.created_at,
  };
}

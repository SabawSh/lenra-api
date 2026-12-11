/**
 * Browser / app errors (`client_errors`, migrations/20261211_client_errors.sql).
 */
import type { ClientErrorInput } from "@/lib/clientErrors/clientErrorInput";
import { pool } from "@/lib/db/connection";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

/** Rows older than this are removed. */
export const CLIENT_ERROR_RETENTION_DAYS = 30;
/** Cleanup runs on roughly one insert in this many. */
const CLEANUP_EVERY = 200;

export async function insertClientError(params: {
  input: ClientErrorInput;
  userId: string | null;
  userAgent: string | null;
}): Promise<void> {
  const { input } = params;
  await pool.execute<ResultSetHeader>(
    `INSERT INTO client_errors (
       user_id, kind, fingerprint, name, message, stack,
       page_url, user_agent, app_platform, context
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      params.userId,
      input.kind,
      input.fingerprint,
      input.name,
      input.message,
      input.stack,
      input.pageUrl,
      params.userAgent,
      input.platform,
      input.context ? JSON.stringify(input.context) : null,
    ],
  );
  if (Math.random() * CLEANUP_EVERY < 1) {
    await pool
      .execute(
        `DELETE FROM client_errors
         WHERE created_at < UTC_TIMESTAMP(3) - INTERVAL ${CLIENT_ERROR_RETENTION_DAYS} DAY
         LIMIT 5000`,
      )
      .catch((err) => console.error("[client-errors] cleanup failed", err));
  }
}

export type AdminClientErrorGroup = {
  fingerprint: string;
  kind: string;
  name: string | null;
  message: string;
  count: number;
  userCount: number;
  firstSeen: Date;
  lastSeen: Date;
  /** Latest occurrence, for the details. */
  latest: {
    id: number;
    stack: string | null;
    pageUrl: string | null;
    userAgent: string | null;
    platform: string | null;
    context: unknown;
    userId: string | null;
    userLabel: string | null;
  };
};

type GroupRow = RowDataPacket & {
  fingerprint: string;
  total: number | string;
  users: number | string;
  first_seen: Date;
  last_seen: Date;
  latest_id: number | string;
};

type DetailRow = RowDataPacket & {
  id: number | string;
  fingerprint: string;
  kind: string;
  name: string | null;
  message: string;
  stack: string | null;
  page_url: string | null;
  user_agent: string | null;
  app_platform: string | null;
  context: unknown;
  user_id: string | null;
  username: string | null;
  phone: string | null;
  email: string | null;
};

function parseContext(value: unknown): unknown {
  if (typeof value !== "string") return value ?? null;
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

/** Errors grouped by fingerprint, most recent first. */
export async function listClientErrorGroupsForAdmin(params: {
  days: number;
  kind?: string | null;
  limit?: number;
}): Promise<AdminClientErrorGroup[]> {
  const days = Math.max(1, Math.min(Math.floor(params.days), CLIENT_ERROR_RETENTION_DAYS));
  const limit = Math.max(1, Math.min(params.limit ?? 100, 250));
  const where = [`created_at >= UTC_TIMESTAMP(3) - INTERVAL ${days} DAY`];
  const values: string[] = [];
  if (params.kind) {
    where.push("kind = ?");
    values.push(params.kind);
  }

  const [groups] = await pool.query<GroupRow[]>(
    `SELECT fingerprint, COUNT(*) AS total, COUNT(DISTINCT user_id) AS users,
            MIN(created_at) AS first_seen, MAX(created_at) AS last_seen,
            MAX(id) AS latest_id
     FROM client_errors
     WHERE ${where.join(" AND ")}
     GROUP BY fingerprint
     ORDER BY last_seen DESC
     LIMIT ${limit}`,
    values,
  );
  if (groups.length === 0) return [];

  const ids = groups.map((g) => Number(g.latest_id));
  const [details] = await pool.query<DetailRow[]>(
    `SELECT c.id, c.fingerprint, c.kind, c.name, c.message, c.stack, c.page_url,
            c.user_agent, c.app_platform, c.context, c.user_id,
            u.username, u.phone, u.email
     FROM client_errors c
     LEFT JOIN users u ON u.id = c.user_id
     WHERE c.id IN (${ids.map(() => "?").join(", ")})`,
    ids,
  );
  const byId = new Map(details.map((d) => [Number(d.id), d]));

  return groups.flatMap((g) => {
    const d = byId.get(Number(g.latest_id));
    if (!d) return [];
    return [
      {
        fingerprint: g.fingerprint,
        kind: d.kind,
        name: d.name,
        message: d.message,
        count: Number(g.total),
        userCount: Number(g.users),
        firstSeen: g.first_seen,
        lastSeen: g.last_seen,
        latest: {
          id: Number(d.id),
          stack: d.stack,
          pageUrl: d.page_url,
          userAgent: d.user_agent,
          platform: d.app_platform,
          context: parseContext(d.context),
          userId: d.user_id,
          userLabel: d.username ?? d.phone ?? d.email ?? null,
        },
      },
    ];
  });
}

export type UserClientError = {
  id: number;
  kind: string;
  name: string | null;
  message: string;
  pageUrl: string | null;
  userAgent: string | null;
  platform: string | null;
  context: unknown;
  createdAt: Date;
};

/** One user's latest errors (admin user page). */
export async function listClientErrorsForUser(
  userId: string,
  limit = 50,
): Promise<UserClientError[]> {
  const n = Math.max(1, Math.min(Math.floor(limit), 200));
  type Row = RowDataPacket & {
    id: number | string;
    kind: string;
    name: string | null;
    message: string;
    page_url: string | null;
    user_agent: string | null;
    app_platform: string | null;
    context: unknown;
    created_at: Date;
  };
  const [rows] = await pool.query<Row[]>(
    `SELECT id, kind, name, message, page_url, user_agent, app_platform, context, created_at
     FROM client_errors
     WHERE user_id = ?
     ORDER BY created_at DESC
     LIMIT ${n}`,
    [userId],
  );
  return rows.map((r) => ({
    id: Number(r.id),
    kind: r.kind,
    name: r.name,
    message: r.message,
    pageUrl: r.page_url,
    userAgent: r.user_agent,
    platform: r.app_platform,
    context: parseContext(r.context),
    createdAt: r.created_at,
  }));
}

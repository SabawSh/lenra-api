/**
 * In-app notification list (`user_notifications`,
 * migrations/20261218_user_notifications.sql): what the header bell shows.
 * The reminder scheduler adds a row for every reminder it sends.
 *
 * Until the migration runs, reads return an empty list and writes are
 * skipped, so reminders keep working.
 */
import { pool } from "@/lib/db/connection";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

import type { UserId } from "@/types/schema";

export type UserNotificationKind = "daily_practice" | "review_digest";

export type UserNotification = {
  id: number;
  kind: string;
  title: string;
  body: string;
  deepLink: string | null;
  createdAt: string;
  read: boolean;
};

const LIST_LIMIT = 30;
const KEEP_DAYS = 60;

function isMissingTable(e: unknown): boolean {
  const err = e as { code?: string; errno?: number };
  return err?.code === "ER_NO_SUCH_TABLE" || err?.errno === 1146;
}

export async function addUserNotification(input: {
  userId: UserId;
  kind: UserNotificationKind;
  title: string;
  body: string;
  deepLink?: string | null;
}): Promise<void> {
  try {
    await pool.execute<ResultSetHeader>(
      `
      INSERT INTO user_notifications (user_id, kind, title, body, deep_link)
      VALUES (?, ?, ?, ?, ?)
      `,
      [
        input.userId,
        input.kind,
        input.title.slice(0, 191),
        input.body.slice(0, 500),
        input.deepLink ?? null,
      ],
    );
  } catch (e) {
    if (isMissingTable(e)) return;
    throw e;
  }
}

export async function listUserNotifications(
  userId: UserId,
): Promise<{ items: UserNotification[]; unreadCount: number }> {
  type Row = RowDataPacket & {
    id: number;
    kind: string;
    title: string;
    body: string;
    deep_link: string | null;
    created_at: Date;
    read_at: Date | null;
  };
  type CountRow = RowDataPacket & { c: number | bigint };
  try {
    const [rows] = await pool.execute<Row[]>(
      `
      SELECT id, kind, title, body, deep_link, created_at, read_at
      FROM user_notifications
      WHERE user_id = ?
      ORDER BY created_at DESC, id DESC
      LIMIT ${LIST_LIMIT}
      `,
      [userId],
    );
    const [count] = await pool.execute<CountRow[]>(
      `SELECT COUNT(*) AS c FROM user_notifications WHERE user_id = ? AND read_at IS NULL`,
      [userId],
    );
    return {
      items: rows.map((r) => ({
        id: Number(r.id),
        kind: String(r.kind),
        title: String(r.title),
        body: String(r.body),
        deepLink: r.deep_link != null ? String(r.deep_link) : null,
        createdAt: new Date(r.created_at).toISOString(),
        read: r.read_at != null,
      })),
      unreadCount: count[0] ? Number(count[0].c) : 0,
    };
  } catch (e) {
    if (isMissingTable(e)) return { items: [], unreadCount: 0 };
    throw e;
  }
}

export async function markAllUserNotificationsRead(userId: UserId): Promise<void> {
  try {
    await pool.execute<ResultSetHeader>(
      `
      UPDATE user_notifications
      SET read_at = CURRENT_TIMESTAMP(3)
      WHERE user_id = ? AND read_at IS NULL
      `,
      [userId],
    );
  } catch (e) {
    if (isMissingTable(e)) return;
    throw e;
  }
}

export async function pruneOldUserNotifications(): Promise<number> {
  try {
    const [res] = await pool.execute<ResultSetHeader>(
      `
      DELETE FROM user_notifications
      WHERE created_at < DATE_SUB(NOW(3), INTERVAL ${KEEP_DAYS} DAY)
      `,
    );
    return res.affectedRows;
  } catch (e) {
    if (isMissingTable(e)) return 0;
    throw e;
  }
}

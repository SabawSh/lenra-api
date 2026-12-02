import { pool } from "@/lib/db/connection";
import { mysqlErrno } from "@/lib/db/queries/paymentOrders";
import type { UserId } from "@/types/schema";
import type { RowDataPacket } from "mysql2/promise";

/** Sensitive admin actions on a user account (`admin_audit_log.action`). */
export type AdminAuditAction =
  | "plan.grant"
  | "plan.extend"
  | "plan.cancel"
  | "user.edit"
  | "user.admin.grant"
  | "user.admin.revoke"
  | "user.suspend"
  | "user.unsuspend"
  | "user.delete";

export type AdminAuditEntry = {
  id: number;
  adminUserId: string | null;
  adminName: string | null;
  targetUserId: string | null;
  action: string;
  payload: unknown;
  createdAt: Date;
};

/**
 * Records an admin action. Never throws: a missing table (migration not yet
 * applied) or a DB hiccup must not fail the action itself.
 */
export async function writeAdminAudit(params: {
  adminUserId: UserId;
  targetUserId: UserId | null;
  action: AdminAuditAction;
  payload?: Record<string, unknown>;
}): Promise<void> {
  try {
    await pool.execute(
      `
        INSERT INTO admin_audit_log (admin_user_id, target_user_id, action, payload)
        VALUES (?, ?, ?, ?)
      `,
      [
        params.adminUserId,
        params.targetUserId,
        params.action,
        params.payload ? JSON.stringify(params.payload) : null,
      ],
    );
  } catch (error) {
    console.error("[adminAuditLog] write failed", {
      action: params.action,
      targetUserId: params.targetUserId,
      message: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function listAdminAuditForUser(
  targetUserId: UserId,
  limit = 100,
): Promise<AdminAuditEntry[]> {
  type Row = RowDataPacket & {
    id: number;
    admin_user_id: string | null;
    admin_name: string | null;
    target_user_id: string | null;
    action: string;
    payload: unknown;
    created_at: Date;
  };
  try {
    const [rows] = await pool.query<Row[]>(
      `
        SELECT
          l.id, l.admin_user_id, l.target_user_id, l.action, l.payload, l.created_at,
          COALESCE(a.name, a.username, a.email, a.phone) AS admin_name
        FROM admin_audit_log l
        LEFT JOIN users a ON a.id = l.admin_user_id
        WHERE l.target_user_id = ?
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT ?
      `,
      [targetUserId, Math.max(1, Math.min(limit, 500))],
    );
    return rows.map((row) => ({
      id: Number(row.id),
      adminUserId: row.admin_user_id,
      adminName: row.admin_name,
      targetUserId: row.target_user_id,
      action: row.action,
      payload:
        typeof row.payload === "string" ? safeJson(row.payload) : row.payload,
      createdAt: row.created_at,
    }));
  } catch (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

/** ER_NO_SUCH_TABLE / ER_BAD_FIELD_ERROR: migration not applied yet. */
export function isMissingTableError(error: unknown): boolean {
  const errno = mysqlErrno(error);
  return errno === 1146 || errno === 1054;
}

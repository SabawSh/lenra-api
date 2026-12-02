import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import { normalizeIranPhone } from "@/lib/auth/phone";
import {
  adminUpdateUserBasics,
  deleteUserById,
  getUserById,
  listUsersForAdmin,
  searchUsersForAdmin,
  setUserSiteAdminFlag,
} from "@/lib/db/queries/users";
import { adminGrantUserSubscription } from "@/lib/db/queries/subscriptions";
import { writeAdminAudit } from "@/lib/db/queries/adminAuditLog";
import { parseAdminUserSearchParams } from "@/lib/admin/userSearchParams";
import { isUserId } from "@/lib/db/userId";
import { isBitpayPlanKey } from "@/lib/payments/plans";
import type { BitpayPlanKey } from "@/lib/payments/plans";
import type { UserId } from "@/types/schema";

type UserLookupResult = {
  id: UserId;
  username: string | null;
  email: string | null;
  phone: string | null;
  name: string | null;
};

function isEmailLike(value: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value);
}

async function resolveUserLookupTerm(
  term: string,
): Promise<UserLookupResult | null> {
  const rows = await listUsersForAdmin({ query: term, limit: 1 });
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    phone: row.phone,
    name: row.name,
  };
}

async function assertAdmin() {
  const user = await getCurrentUser();
  if (!user || !isSiteMediaAdmin(user)) {
    return { ok: false as const, res: NextResponse.json({ error: "forbidden" }, { status: 403 }) };
  }
  return { ok: true as const, user };
}

/**
 * GET  /api/admin/user-plans?q=&plan=&active=&suspended=&sort=&page=
 * Paginated, filtered user list ({ users, total, page, pageSize }).
 * With `single=1` it resolves one user from an id/email/phone/username.
 *
 * POST /api/admin/user-plans
 * Body: { userId: string; planKey: 'monthly'|'every6Months'|'yearly' }
 *
 * Admin-only. Creates an active subscription row with `source='admin'`.
 */
export async function GET(req: Request) {
  const admin = await assertAdmin();
  if (!admin.ok) return admin.res;

  const url = new URL(req.url);
  const q = url.searchParams.get("q") ?? "";
  // Legacy single-user lookup (kept for older clients).
  if (q.trim() && url.searchParams.get("single") === "1") {
    const user = await resolveUserLookupTerm(q);
    return NextResponse.json({ ok: true, user });
  }

  const result = await searchUsersForAdmin(
    parseAdminUserSearchParams(url.searchParams),
  );
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(req: Request) {
  const admin = await assertAdmin();
  if (!admin.ok) return admin.res;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const record =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  if (!record) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const userIdRaw = record.userId;
  const planKeyRaw = record.planKey;

  if (typeof userIdRaw !== "string" || !isUserId(userIdRaw)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
  if (typeof planKeyRaw !== "string" || !isBitpayPlanKey(planKeyRaw)) {
    return NextResponse.json({ error: "Invalid planKey" }, { status: 400 });
  }

  const userId = userIdRaw as UserId;
  const planKey = planKeyRaw as BitpayPlanKey;

  const existing = await getUserById(userId);
  if (!existing) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const expiresAt = await adminGrantUserSubscription({ userId, planKey });
  await writeAdminAudit({
    adminUserId: admin.user.id,
    targetUserId: userId,
    action: "plan.grant",
    payload: { planKey, expiresAt },
  });
  return NextResponse.json({ ok: true, expiresAt });
}

export async function PATCH(req: Request) {
  const admin = await assertAdmin();
  if (!admin.ok) return admin.res;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const record =
    body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  if (!record) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const userIdRaw = record.userId;
  if (typeof userIdRaw !== "string" || !isUserId(userIdRaw)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  if ("isAdmin" in record) {
    if (typeof record.isAdmin !== "boolean") {
      return NextResponse.json({ error: "Invalid isAdmin value" }, { status: 400 });
    }

    try {
      const user = await setUserSiteAdminFlag(userIdRaw, record.isAdmin);
      if (!user) {
        return NextResponse.json({ error: "User not found" }, { status: 404 });
      }
      await writeAdminAudit({
        adminUserId: admin.user.id,
        targetUserId: userIdRaw,
        action: record.isAdmin ? "user.admin.grant" : "user.admin.revoke",
      });
      return NextResponse.json({ ok: true, user });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return NextResponse.json({ error: message }, { status: 400 });
    }
  }

  const name =
    record.name == null ? null : String(record.name).trim() || null;
  const username =
    record.username == null ? null : String(record.username).trim().toLowerCase() || null;
  const email =
    record.email == null ? null : String(record.email).trim().toLowerCase() || null;
  const phoneRaw =
    record.phone == null ? null : String(record.phone).trim();
  const phone = phoneRaw ? normalizeIranPhone(phoneRaw) : null;
  if (phoneRaw && !phone) {
    return NextResponse.json({ error: "Invalid phone" }, { status: 400 });
  }
  if (email && !isEmailLike(email)) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  try {
    const before = await getUserById(userIdRaw);
    const user = await adminUpdateUserBasics({
      userId: userIdRaw,
      name,
      username,
      email,
      phone,
    });
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    await writeAdminAudit({
      adminUserId: admin.user.id,
      targetUserId: userIdRaw,
      action: "user.edit",
      payload: {
        before: before
          ? { name: before.name, username: before.username, email: before.email, phone: before.phone }
          : null,
        after: { name, username, email, phone },
      },
    });
    return NextResponse.json({ ok: true, user });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const admin = await assertAdmin();
  if (!admin.ok) return admin.res;

  const url = new URL(req.url);
  const userId = url.searchParams.get("userId") ?? "";
  if (!isUserId(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  try {
    const target = await getUserById(userId);
    const deleted = await deleteUserById(userId);
    if (!deleted) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    await writeAdminAudit({
      adminUserId: admin.user.id,
      targetUserId: userId,
      action: "user.delete",
      payload: target
        ? { name: target.name, username: target.username, email: target.email, phone: target.phone }
        : undefined,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[admin/user-plans] DELETE failed", { userId, message });
    return NextResponse.json(
      { error: message || "Delete failed" },
      { status: 500 },
    );
  }
}


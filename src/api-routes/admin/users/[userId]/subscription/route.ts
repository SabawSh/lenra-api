import { NextResponse } from "next/server";
import { readJsonObject, requireAdmin } from "@/lib/admin/requireAdmin";
import { writeAdminAudit } from "@/lib/db/queries/adminAuditLog";
import {
  ADMIN_EXTEND_MAX_DAYS,
  adminCancelActiveSubscriptions,
  adminExtendActiveSubscription,
} from "@/lib/db/queries/subscriptions";
import { getUserById } from "@/lib/db/queries/users";
import { isUserId } from "@/lib/db/userId";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ userId: string }> };

/**
 * PATCH /api/admin/users/:userId/subscription
 * Body: { action: "extend", days: number } | { action: "cancel" }
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.res;

  const { userId } = await params;
  if (!isUserId(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
  const body = await readJsonObject(req);
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  if (!(await getUserById(userId))) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (body.action === "extend") {
    const days = Number(body.days);
    if (!Number.isInteger(days) || days < 1 || days > ADMIN_EXTEND_MAX_DAYS) {
      return NextResponse.json(
        { error: `days must be a whole number from 1 to ${ADMIN_EXTEND_MAX_DAYS}` },
        { status: 400 },
      );
    }
    const result = await adminExtendActiveSubscription({ userId, days });
    if (!result) {
      return NextResponse.json(
        { error: "This user has no active plan to extend" },
        { status: 409 },
      );
    }
    await writeAdminAudit({
      adminUserId: admin.user.id,
      targetUserId: userId,
      action: "plan.extend",
      payload: { days, subscriptionId: result.subscriptionId, expiresAt: result.expiresAt },
    });
    return NextResponse.json({ ok: true, expiresAt: result.expiresAt });
  }

  if (body.action === "cancel") {
    const cancelled = await adminCancelActiveSubscriptions(userId);
    if (cancelled === 0) {
      return NextResponse.json(
        { error: "This user has no active plan to cancel" },
        { status: 409 },
      );
    }
    await writeAdminAudit({
      adminUserId: admin.user.id,
      targetUserId: userId,
      action: "plan.cancel",
      payload: { cancelled },
    });
    return NextResponse.json({ ok: true, cancelled });
  }

  return NextResponse.json(
    { error: 'action must be "extend" or "cancel"' },
    { status: 400 },
  );
}

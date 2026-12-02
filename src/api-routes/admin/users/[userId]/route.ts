import { NextResponse } from "next/server";
import { readJsonObject, requireAdmin } from "@/lib/admin/requireAdmin";
import { parseTimelineCursor } from "@/lib/admin/userTimeline";
import { writeAdminAudit } from "@/lib/db/queries/adminAuditLog";
import {
  getAdminUserDetail,
  getAdminUserTimeline,
} from "@/lib/db/queries/adminUserDetail";
import { getUserById, setUserSuspended } from "@/lib/db/queries/users";
import { isUserId } from "@/lib/db/userId";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ userId: string }> };

/**
 * GET /api/admin/users/:userId            full profile
 * GET /api/admin/users/:userId?before=ISO only the next timeline page
 */
export async function GET(req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.res;

  const { userId } = await params;
  if (!isUserId(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  const before = new URL(req.url).searchParams.get("before");
  if (before) {
    if (!(await getUserById(userId))) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    const timeline = await getAdminUserTimeline(userId, parseTimelineCursor(before));
    return NextResponse.json({ timeline });
  }

  const detail = await getAdminUserDetail(userId);
  if (!detail) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }
  return NextResponse.json(JSON.parse(JSON.stringify({ user: detail })));
}

/**
 * PATCH /api/admin/users/:userId
 * Body: { suspended: boolean }
 */
export async function PATCH(req: Request, { params }: Ctx) {
  const admin = await requireAdmin();
  if (!admin.ok) return admin.res;

  const { userId } = await params;
  if (!isUserId(userId)) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }
  const body = await readJsonObject(req);
  if (!body || typeof body.suspended !== "boolean") {
    return NextResponse.json(
      { error: "Body must be { suspended: boolean }" },
      { status: 400 },
    );
  }
  if (body.suspended && userId === admin.user.id) {
    return NextResponse.json(
      { error: "You cannot suspend your own account" },
      { status: 400 },
    );
  }

  try {
    const user = await setUserSuspended(userId, body.suspended);
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    await writeAdminAudit({
      adminUserId: admin.user.id,
      targetUserId: userId,
      action: body.suspended ? "user.suspend" : "user.unsuspend",
    });
    return NextResponse.json({ ok: true, suspendedAt: user.suspendedAt });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

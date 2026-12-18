import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { listUserNotifications } from "@/lib/db/userNotifications";
import { NextResponse } from "next/server";

/**
 * GET /api/notifications: the signed-in learner's latest reminders (newest
 * first, at most 30) and how many are unread. Shown by the header bell.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await listUserNotifications(user.id);
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}

import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { markAllUserNotificationsRead } from "@/lib/db/userNotifications";
import { NextResponse } from "next/server";

/** POST /api/notifications/read: marks all of the learner's notifications read. */
export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await markAllUserNotificationsRead(user.id);
  return NextResponse.json({ ok: true });
}

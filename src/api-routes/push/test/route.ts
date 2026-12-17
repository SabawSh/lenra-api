import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { tryLogNotificationSent } from "@/lib/db/pushNotificationLog";
import { buildTestPayload } from "@/lib/push/server/digest";
import { sendPushToUser } from "@/lib/push/server/sendToUser";
import { isWebPushConfigured } from "@/lib/push/server/vapid";
import { NextResponse } from "next/server";

/**
 * POST /api/push/test: sends a test notification to the signed-in user's own
 * devices, at most once a minute. The answer says how many devices got it and,
 * for the rest, what the push service replied (to tell a blocked push service
 * from an expired subscription).
 */
export async function POST() {
  if (!isWebPushConfigured()) {
    return NextResponse.json({ error: "not_configured" }, { status: 503 });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const minuteKey = new Date().toISOString().slice(0, 16);
  if (!(await tryLogNotificationSent(user.id, `test:${user.id}:${minuteKey}`))) {
    return NextResponse.json({ error: "too_soon" }, { status: 429 });
  }

  const result = await sendPushToUser(user.id, buildTestPayload());
  return NextResponse.json({
    subscriptionCount: result.subscriptionCount,
    sent: result.sent,
    failed: result.failed,
    errors: result.errors.map((e) => ({
      statusCode: e.statusCode ?? null,
      expired: Boolean(e.expired),
      detail: e.detail ?? null,
    })),
  });
}

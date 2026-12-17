import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { setPushEnabled } from "@/lib/db/notificationSettings";
import { upsertPushSubscription } from "@/lib/db/pushSubscriptions";
import {
  isPlausibleFcmToken,
  nativePushEndpoint,
} from "@/lib/push/server/fcmNative";
import { NextResponse } from "next/server";

/**
 * POST /api/push/native/subscribe { token }: the Android app's Firebase device
 * token (see lib/push/server/fcmNative.ts). Stored next to Web Push
 * subscriptions so reminders reach the app too. `refreshOnly: true` (sent on
 * app launch) updates the token without turning notifications on. Removed with
 * DELETE /api/push/unsubscribe { endpoint: "fcm-native:<token>" }.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    token?: unknown;
    refreshOnly?: unknown;
  } | null;
  const token = typeof body?.token === "string" ? body.token.trim() : "";
  if (!isPlausibleFcmToken(token)) {
    return NextResponse.json({ error: "Invalid token" }, { status: 400 });
  }

  try {
    const row = await upsertPushSubscription({
      userId: user.id,
      endpoint: nativePushEndpoint(token),
      p256dh: "",
      auth: "",
      platform: "android-app",
      userAgent: req.headers.get("user-agent"),
    });
    // The app re-sends its token on every launch (refreshOnly) to follow
    // Firebase's token rotation; only an explicit "turn on" flips the setting.
    if (body?.refreshOnly !== true) await setPushEnabled(user.id, true);
    return NextResponse.json({ subscription: { id: row.id, platform: row.platform } });
  } catch (e) {
    console.error("[push native subscribe]", e);
    return NextResponse.json({ error: "subscribe_failed" }, { status: 500 });
  }
}

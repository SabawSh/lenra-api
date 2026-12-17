import type { PushNotificationPayload } from "@/lib/push/types";
import type { UserReminderPushCandidate } from "@/lib/db/queries/pushReminders";
import { localDateKey } from "./reminderTiming";

import type { UserId } from "@/types/schema";

/**
 * Reminder texts. Learners are Persian speakers, so these are Persian, in the
 * app's friendly spoken tone (see the persian-copy-editor voice guide).
 */

const TITLE = "لنرا";

function fa(n: number): string {
  return n.toLocaleString("fa-IR");
}

export function reviewDigestNotificationKey(userId: UserId, dateKey?: string) {
  return `review-digest:${userId}:${dateKey ?? localDateKey()}`;
}

export function dailyPracticeNotificationKey(userId: UserId, dateKey?: string) {
  return `daily-practice:${userId}:${dateKey ?? localDateKey()}`;
}

export function buildReviewDigestPayload(
  candidate: Pick<UserReminderPushCandidate, "dueCount">,
): PushNotificationPayload {
  const { dueCount } = candidate;
  return {
    title: TITLE,
    body:
      dueCount === 1
        ? "یه جمله برای مرور امروز آماده‌ست؛ کمتر از یه دقیقه طول می‌کشه."
        : `${fa(dueCount)} جمله برای مرور امروز آماده‌ست.`,
    deepLink: "/dashboard/reminders",
    tag: "lenra-review",
  };
}

export function buildDailyPracticePayload(input: {
  streakCurrent: number;
  dailyGoalMinutes: number;
}): PushNotificationPayload {
  const minutes = input.dailyGoalMinutes > 0 ? input.dailyGoalMinutes : 10;
  const body =
    input.streakCurrent > 0
      ? `زنجیره‌ی ${fa(input.streakCurrent)} روزه‌ت رو نگه دار؛ ${fa(minutes)} دقیقه تمرین امروز کافیه 🔥`
      : `امروز هنوز تمرین نکردی. ${fa(minutes)} دقیقه با یه صحنه‌ی فیلم؟ 🎬`;
  return { title: TITLE, body, deepLink: "/dashboard", tag: "lenra-daily" };
}

export function buildTestPayload(): PushNotificationPayload {
  return {
    title: TITLE,
    body: "اعلان‌ها روشنه ✅ یادآورهای تمرین همین‌طوری به دستت می‌رسه.",
    deepLink: "/dashboard",
    tag: "lenra-test",
  };
}

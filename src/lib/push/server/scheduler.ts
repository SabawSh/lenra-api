import {
  listUsersForDailyPracticePush,
  listUsersForReviewReminderPush,
} from "@/lib/db/queries/pushReminders";
import { tryLogNotificationSent, pruneOldNotificationLogs } from "@/lib/db/pushNotificationLog";
import { isWebPushConfigured } from "./vapid";
import {
  buildDailyPracticePayload,
  buildReviewDigestPayload,
  dailyPracticeNotificationKey,
  reviewDigestNotificationKey,
} from "./digest";
import { pushLog } from "./logger";
import { remindersDueAt } from "./reminderTiming";
import { sendPushToUser } from "./sendToUser";

export type SchedulerRunResult = {
  reviewUsers: number;
  reviewSent: number;
  dailyUsers: number;
  dailySent: number;
  prunedLogs: number;
};

/**
 * One pass: sends the reminders whose window is open now (see reminderTiming).
 * Each reminder goes out at most once per user per day: the log row is the
 * lock, so overlapping runs (two containers during a deploy) never double-send.
 */
export async function runPushReminderScheduler(
  now: Date = new Date(),
): Promise<SchedulerRunResult> {
  const result: SchedulerRunResult = {
    reviewUsers: 0,
    reviewSent: 0,
    dailyUsers: 0,
    dailySent: 0,
    prunedLogs: 0,
  };
  if (!isWebPushConfigured()) {
    pushLog.warn("scheduler skipped — VAPID not configured");
    return result;
  }

  const due = remindersDueAt(now);

  if (due.reviewDigest) {
    const candidates = await listUsersForReviewReminderPush();
    result.reviewUsers = candidates.length;
    for (const candidate of candidates) {
      if (!(await tryLogNotificationSent(candidate.userId, reviewDigestNotificationKey(candidate.userId)))) {
        continue;
      }
      const sent = await sendPushToUser(candidate.userId, buildReviewDigestPayload(candidate));
      if (sent.sent > 0) result.reviewSent += 1;
    }
  }

  if (due.dailyPractice) {
    const candidates = await listUsersForDailyPracticePush();
    result.dailyUsers = candidates.length;
    for (const candidate of candidates) {
      if (!(await tryLogNotificationSent(candidate.userId, dailyPracticeNotificationKey(candidate.userId)))) {
        continue;
      }
      const sent = await sendPushToUser(candidate.userId, buildDailyPracticePayload(candidate));
      if (sent.sent > 0) result.dailySent += 1;
    }
  }

  result.prunedLogs = await pruneOldNotificationLogs();

  if (result.reviewSent > 0 || result.dailySent > 0) {
    console.log("[push] reminders sent", result);
  }
  return result;
}

const LOOP_INTERVAL_MS = 10 * 60 * 1000;
const FIRST_RUN_DELAY_MS = 60 * 1000;

/**
 * Runs the scheduler inside the API process every 10 minutes. There has been
 * no external cron since the move off Vercel. On by default in production; set
 * PUSH_SCHEDULER=off to disable it (or =on to run it in development).
 */
export function startPushReminderLoop(): void {
  const flag = process.env.PUSH_SCHEDULER?.trim().toLowerCase();
  const enabled = flag ? flag === "on" : process.env.NODE_ENV === "production";
  if (!enabled) return;

  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await runPushReminderScheduler();
    } catch (err) {
      pushLog.error("scheduler run failed", {
        message: err instanceof Error ? err.message : String(err),
      });
    } finally {
      running = false;
    }
  };

  setTimeout(() => void tick(), FIRST_RUN_DELAY_MS).unref();
  setInterval(() => void tick(), LOOP_INTERVAL_MS).unref();
  console.log("push reminders: scheduler on (every 10 min)");
}

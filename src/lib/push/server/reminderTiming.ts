/**
 * When each reminder may go out, in the app time zone (the process runs in
 * Asia/Tehran, see lib/time/appTimeZone.ts). No database access
 * (tested in reminderTiming.test.ts).
 *
 * The scheduler runs every few minutes and each reminder is sent at most once
 * per user per day (push_notification_log), so a window only says from when
 * to when the first send of the day may happen.
 */

/** Review digest: from 10:00, once a day. */
export const REVIEW_DIGEST_FROM_HOUR = 10;
/** Daily practice nudge: from 20:00, only if the learner has not practised yet. */
export const DAILY_PRACTICE_FROM_HOUR = 20;
/** Nothing is sent from 23:00 until the morning. */
export const QUIET_FROM_HOUR = 23;

/** Local calendar day as YYYY-MM-DD (matches users' day_key columns). */
export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export type DueReminders = { reviewDigest: boolean; dailyPractice: boolean };

export function remindersDueAt(now: Date): DueReminders {
  const hour = now.getHours();
  const awake = hour < QUIET_FROM_HOUR;
  return {
    reviewDigest: awake && hour >= REVIEW_DIGEST_FROM_HOUR,
    dailyPractice: awake && hour >= DAILY_PRACTICE_FROM_HOUR,
  };
}

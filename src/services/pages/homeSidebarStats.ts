import { getStreakForUser } from "@/lib/db/learningStreak";
import { listUserReminderDayCounts } from "@/lib/db/queries/userReminders";
import { getUserXpSummary } from "@/lib/db/userXp";
import {
  dayBoundsFromIsoDate,
  parseRemindersPageFilters,
} from "@/lib/learning/remindersPageFilters";
import type { UserId } from "@/types/schema";

/**
 * Sentences due for review today — the same day window and join as the
 * Review page's "today" list (one reminder row per sentence), for the badge
 * on the Review tab. Never fails the sidebar: 0 on error.
 */
async function countReviewDueToday(userId: UserId, now: Date): Promise<number> {
  try {
    const { date } = parseRemindersPageFilters({}, now);
    const { start, end } = dayBoundsFromIsoDate(date);
    const rows = await listUserReminderDayCounts({
      userId,
      rangeStart: start,
      rangeEnd: end,
    });
    return rows.reduce((sum, row) => sum + row.count, 0);
  } catch {
    return 0;
  }
}

export async function buildHomeSidebarStats(userId: UserId, now = new Date()) {
  const [progression, streak, reviewDueToday] = await Promise.all([
    getUserXpSummary(userId),
    getStreakForUser(userId),
    countReviewDueToday(userId, now),
  ]);
  return { progression, streakCurrent: streak.current, reviewDueToday };
}

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { remindersDueAt } from "./reminderTiming.js";
import { buildDailyPracticePayload, buildReviewDigestPayload } from "./digest.js";

/** A local time (the process runs in the app zone). */
function at(hour: number, minute = 0): Date {
  return new Date(2026, 11, 17, hour, minute);
}

describe("remindersDueAt", () => {
  it("sends nothing at night or early morning", () => {
    for (const h of [0, 1, 5, 9, 23]) {
      assert.deepEqual(remindersDueAt(at(h)), { reviewDigest: false, dailyPractice: false }, `hour ${h}`);
    }
  });

  it("opens the review digest from 10:00", () => {
    assert.deepEqual(remindersDueAt(at(9, 59)), { reviewDigest: false, dailyPractice: false });
    assert.deepEqual(remindersDueAt(at(10)), { reviewDigest: true, dailyPractice: false });
    assert.deepEqual(remindersDueAt(at(19, 59)), { reviewDigest: true, dailyPractice: false });
  });

  it("opens the daily practice nudge from 20:00 until 23:00", () => {
    assert.deepEqual(remindersDueAt(at(20)), { reviewDigest: true, dailyPractice: true });
    assert.deepEqual(remindersDueAt(at(22, 59)), { reviewDigest: true, dailyPractice: true });
  });
});

describe("reminder texts", () => {
  it("are Persian with Persian digits", () => {
    const review = buildReviewDigestPayload({ dueCount: 12 });
    assert.equal(review.title, "لنرا");
    assert.match(review.body, /۱۲ جمله/);
    assert.doesNotMatch(review.body, /[A-Za-z]/);
  });

  it("mentions the streak only when there is one", () => {
    const withStreak = buildDailyPracticePayload({ streakCurrent: 4, dailyGoalMinutes: 15 });
    assert.match(withStreak.body, /۴ روزه/);
    assert.match(withStreak.body, /۱۵ دقیقه/);
    const fresh = buildDailyPracticePayload({ streakCurrent: 0, dailyGoalMinutes: 5 });
    assert.doesNotMatch(fresh.body, /زنجیره/);
    assert.match(fresh.body, /۵ دقیقه/);
  });

  it("falls back to 10 minutes without a goal", () => {
    assert.match(buildDailyPracticePayload({ streakCurrent: 0, dailyGoalMinutes: 0 }).body, /۱۰ دقیقه/);
  });
});

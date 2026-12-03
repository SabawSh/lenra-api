import assert from "node:assert/strict";
import { test } from "node:test";
import {
  INVITE_CODE_LENGTH,
  REFERRAL_MAX_REWARDED,
  generateInviteCode,
  inviterMayBeRewarded,
  isInviteCodeFormat,
  referralRewardWindow,
} from "./referralRules";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-03T10:00:00.000Z");

test("invite codes are 7 lowercase, unambiguous characters", () => {
  let i = 0;
  const code = generateInviteCode((max) => (i++ * 7) % max);
  assert.equal(code.length, INVITE_CODE_LENGTH);
  assert.equal(isInviteCodeFormat(code), true);
  assert.equal(isInviteCodeFormat("abcdefg"), true);
  // Look-alikes and wrong shapes are rejected.
  for (const bad of ["abcdef", "abcdefgh", "ABCDEFG", "abcdefi", "abcdef0", "abcdef1", "abcdefl", "abc-efg", null, undefined]) {
    assert.equal(isInviteCodeFormat(bad), false, String(bad));
  }
});

test("reward starts after the free trial", () => {
  const trialEndsAt = new Date(now.getTime() + 20 * DAY);
  const w = referralRewardWindow({ now, activePlanExpiresAt: null, trialEndsAt });
  assert.equal(w.startsAt.getTime(), trialEndsAt.getTime());
  assert.equal(w.expiresAt.getTime(), trialEndsAt.getTime() + 7 * DAY);
});

test("reward starts after a running plan that outlasts the trial", () => {
  const trialEndsAt = new Date(now.getTime() - 5 * DAY);
  const planEnds = new Date(now.getTime() + 40 * DAY);
  const w = referralRewardWindow({ now, activePlanExpiresAt: planEnds, trialEndsAt });
  assert.equal(w.startsAt.getTime(), planEnds.getTime());
});

test("reward starts now when nothing is running", () => {
  const w = referralRewardWindow({
    now,
    activePlanExpiresAt: null,
    trialEndsAt: new Date(now.getTime() - DAY),
  });
  assert.equal(w.startsAt.getTime(), now.getTime());
  assert.equal(w.expiresAt.getTime(), now.getTime() + 7 * DAY);
});

test("inviter cap", () => {
  assert.equal(inviterMayBeRewarded(0), true);
  assert.equal(inviterMayBeRewarded(REFERRAL_MAX_REWARDED - 1), true);
  assert.equal(inviterMayBeRewarded(REFERRAL_MAX_REWARDED), false);
});

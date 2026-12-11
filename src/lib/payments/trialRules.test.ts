import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  freeClipLimit,
  freeClipUsage,
  getTrialEndsAt,
  hasFreeClipsLeft,
  isWithinFreeTrial,
  trialSignupCutoff,
} from "./trialRules.js";

const DAY = 24 * 60 * 60 * 1000;
const ENV_KEYS = [
  "LEARNING_TRIAL_DAYS",
  "LEARNING_TRIAL_SIGNUP_CUTOFF",
  "FREE_CLIP_LIMIT",
] as const;
const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));

afterEach(() => {
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

describe("timed trial and sign-up cutoff", () => {
  it("keeps the 30-day trial when no cutoff is set", () => {
    delete process.env.LEARNING_TRIAL_SIGNUP_CUTOFF;
    delete process.env.LEARNING_TRIAL_DAYS;
    const created = new Date("2026-12-01T00:00:00Z");
    assert.equal(getTrialEndsAt(created).getTime(), created.getTime() + 30 * DAY);
  });

  it("keeps the trial for accounts created before the cutoff", () => {
    process.env.LEARNING_TRIAL_SIGNUP_CUTOFF = "2026-12-15T00:00:00Z";
    const created = new Date("2026-12-10T00:00:00Z");
    assert.equal(getTrialEndsAt(created).getTime(), created.getTime() + 30 * DAY);
    assert.equal(isWithinFreeTrial(created, new Date("2026-12-20T00:00:00Z")), true);
  });

  it("gives no timed trial from the cutoff on", () => {
    process.env.LEARNING_TRIAL_SIGNUP_CUTOFF = "2026-12-15T00:00:00Z";
    const created = new Date("2026-12-15T00:00:00Z");
    assert.equal(getTrialEndsAt(created).getTime(), created.getTime());
    assert.equal(isWithinFreeTrial(created, created), false);
  });

  it("ignores an unreadable cutoff", () => {
    process.env.LEARNING_TRIAL_SIGNUP_CUTOFF = "soon";
    assert.equal(trialSignupCutoff(), null);
  });
});

describe("free clips", () => {
  it("defaults to 10 clips and reads FREE_CLIP_LIMIT", () => {
    delete process.env.FREE_CLIP_LIMIT;
    assert.equal(freeClipLimit(), 10);
    process.env.FREE_CLIP_LIMIT = "20";
    assert.equal(freeClipLimit(), 20);
    process.env.FREE_CLIP_LIMIT = "-1";
    assert.equal(freeClipLimit(), 10);
  });

  it("allows practice until the limit is reached", () => {
    const ids = Array.from({ length: 10 }, (_, i) => `p${i}`);
    assert.equal(hasFreeClipsLeft(freeClipUsage(10, ids.slice(0, 9))), true);
    assert.equal(hasFreeClipsLeft(freeClipUsage(10, ids)), false);
    assert.equal(hasFreeClipsLeft(freeClipUsage(0, [])), false);
  });

  it("caps the counted clips at the limit", () => {
    const usage = freeClipUsage(2, ["a", "b", "c"]);
    assert.deepEqual(usage, { limit: 2, used: 2, partIds: ["a", "b"] });
  });
});

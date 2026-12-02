import assert from "node:assert/strict";
import { test } from "node:test";
import {
  LAST_ACTIVE_TOUCH_INTERVAL_MS,
  isUserSuspended,
  shouldTouchLastActive,
} from "./lastActive";

const now = new Date("2026-12-02T12:00:00.000Z");

test("touches when last_active was never set", () => {
  assert.equal(shouldTouchLastActive(null, now), true);
  assert.equal(shouldTouchLastActive(undefined, now), true);
});

test("skips writes inside the throttle window", () => {
  const recent = new Date(now.getTime() - 60_000);
  assert.equal(shouldTouchLastActive(recent, now), false);
  const edge = new Date(now.getTime() - LAST_ACTIVE_TOUCH_INTERVAL_MS + 1);
  assert.equal(shouldTouchLastActive(edge, now), false);
});

test("writes once the window has passed", () => {
  const old = new Date(now.getTime() - LAST_ACTIVE_TOUCH_INTERVAL_MS);
  assert.equal(shouldTouchLastActive(old, now), true);
  assert.equal(shouldTouchLastActive("2026-11-01T00:00:00Z", now), true);
});

test("repairs future or unparsable timestamps", () => {
  assert.equal(shouldTouchLastActive(new Date(now.getTime() + 60_000), now), true);
  assert.equal(shouldTouchLastActive("not a date", now), true);
});

test("suspension is read from suspendedAt", () => {
  assert.equal(isUserSuspended({ suspendedAt: null }), false);
  assert.equal(isUserSuspended({}), false);
  assert.equal(isUserSuspended({ suspendedAt: now }), true);
});

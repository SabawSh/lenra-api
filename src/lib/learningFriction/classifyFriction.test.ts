import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  EVENT_DELIVERY_GRACE_MS,
  classifyClipEvents,
  frictionStatus,
  groupClipFriction,
  summarizeMicFriction,
  type RawFrictionEvent,
} from "./classifyFriction.js";

const DAY1 = new Date("2026-12-10T10:00:00Z");
const DAY2 = new Date("2026-12-11T10:00:00Z");

function ev(
  type: string,
  detail: Record<string, unknown> | null = null,
  over: Partial<RawFrictionEvent> = {},
): RawFrictionEvent {
  return {
    userId: "u1",
    partId: "p1",
    videoId: "v1",
    sectionIndex: 2,
    type,
    detail,
    platform: "web",
    createdAt: DAY1,
    ...over,
  };
}

const reason = (events: RawFrictionEvent[]) => classifyClipEvents(events)?.reason;

describe("classifyClipEvents", () => {
  it("microphone problems win over everything else", () => {
    assert.equal(
      reason([ev("many_failed_tries", { failedTries: 3 }), ev("mic_unavailable")]),
      "technical",
    );
  });

  it("3 wrong answers is stuck, also when only a skip says so", () => {
    assert.equal(reason([ev("many_failed_tries", { failedTries: 3 })]), "stuck");
    assert.equal(
      reason([ev("clip_skipped", { priorAttempts: 4, failedTries: 0 })]),
      "stuck",
    );
  });

  it("leaving after a try is giving up; without one it is not", () => {
    assert.equal(reason([ev("clip_skipped", { failedTries: 1 })]), "gave_up");
    assert.equal(
      reason([ev("clip_abandoned", { failedTries: 0, speakingAttempts: 2 })]),
      "gave_up",
    );
    assert.equal(
      reason([ev("clip_abandoned", { failedTries: 0, speakingAttempts: 0 })]),
      "left",
    );
    assert.equal(
      reason([ev("clip_skipped", { failedTries: 0, priorAttempts: 0 })]),
      "skipped_untried",
    );
  });

  it("only switching to drag is the mildest reason", () => {
    assert.equal(reason([ev("switched_to_drag")]), "switched_to_drag");
  });

  it("skipping an already solved clip does not count", () => {
    assert.equal(classifyClipEvents([ev("clip_skipped", { wasCompleted: true })]), null);
    assert.equal(classifyClipEvents([ev("clip_skipped", { reviewMode: true })]), null);
  });

  it("marks clips struggled with on more than one day", () => {
    const r = classifyClipEvents([
      ev("clip_skipped", { failedTries: 1 }),
      ev("clip_abandoned", { failedTries: 2 }, { createdAt: DAY2 }),
    ]);
    assert.equal(r?.repeated, true);
    assert.equal(r?.maxFailedTries, 2);
  });
});

describe("groupClipFriction", () => {
  it("groups per learner and clip and sorts strongest reason first", () => {
    const rows = groupClipFriction([
      ev("switched_to_drag", null, { partId: "p2" }),
      ev("many_failed_tries", { failedTries: 3 }, { createdAt: DAY2 }),
      ev("clip_skipped", { failedTries: 3 }, { createdAt: DAY2 }),
      ev("mic_permission_denied", null, { partId: null }),
    ]);
    assert.deepEqual(
      rows.map((r) => [r.partId, r.reason]),
      [
        ["p1", "stuck"],
        ["p2", "switched_to_drag"],
      ],
    );
    assert.equal(rows[0]!.counts.many_failed_tries, 1);
    assert.equal(rows[0]!.counts.clip_skipped, 1);
  });
});

describe("summarizeMicFriction", () => {
  it("groups by type, platform, engine and code and counts learners", () => {
    const groups = summarizeMicFriction([
      ev("mic_permission_denied", { code: "not_allowed", engine: "web-speech" }),
      ev("mic_permission_denied", { code: "not_allowed", engine: "web-speech" }, { userId: "u2" }),
      ev("mic_permission_denied", { code: "not_allowed", engine: "web-speech" }, { userId: "u2" }),
      ev("stt_failed", { code: "network", engine: "deepgram" }, { platform: "android" }),
      ev("many_failed_tries"),
    ]);
    assert.equal(groups.length, 2);
    assert.deepEqual(
      { type: groups[0]!.type, count: groups[0]!.count, users: groups[0]!.userCount },
      { type: "mic_permission_denied", count: 3, users: 2 },
    );
    assert.equal(groups[1]!.platform, "android");
  });
});

describe("frictionStatus", () => {
  const at = (iso: string) => new Date(iso);

  it("is open while the clip was never solved", () => {
    assert.equal(frictionStatus(null, DAY1), "open");
    assert.equal(frictionStatus(undefined, DAY1), "open");
  });

  it("is recovered when solved after the struggle", () => {
    assert.equal(frictionStatus(at("2026-12-10T10:00:08Z"), DAY1), "recovered");
  });

  it("is recovered when the solve beat the batched event to the server", () => {
    // Switched to drag, solved 2 s later, event arrived 4 s after the switch.
    const eventReceived = at("2026-12-15T18:43:35.622Z");
    const solved = at("2026-12-15T18:43:33.737Z");
    assert.equal(frictionStatus(solved, eventReceived), "recovered");
  });

  it("stays open when the only solve is well before the struggle", () => {
    const solvedLongBefore = new Date(DAY1.getTime() - EVENT_DELIVERY_GRACE_MS - 1);
    assert.equal(frictionStatus(solvedLongBefore, DAY1), "open");
    assert.equal(frictionStatus(at("2026-12-09T10:00:00Z"), DAY1), "open");
  });
});

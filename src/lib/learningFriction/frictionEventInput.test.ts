import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_FRICTION_EVENTS_PER_REQUEST,
  cleanFrictionDetail,
  parseFrictionBatch,
  skipFrictionDetail,
} from "./frictionEventInput.js";

const PART = "45c6167a-5ec0-4fb6-91cb-d5dbbc0fee36";
const VIDEO = "7854d44c-d828-46b4-a1e3-c02116b4f9ac";

describe("parseFrictionBatch", () => {
  it("accepts a valid event and defaults the platform", () => {
    const r = parseFrictionBatch({
      events: [
        {
          type: "many_failed_tries",
          partId: PART,
          videoId: VIDEO,
          sectionIndex: 3,
          detail: { failedTries: 3, inputMode: "voice" },
        },
      ],
    });
    assert.ok(r);
    assert.equal(r.platform, "web");
    assert.deepEqual(r.events[0], {
      type: "many_failed_tries",
      partId: PART,
      videoId: VIDEO,
      sectionIndex: 3,
      detail: { failedTries: 3, inputMode: "voice" },
    });
  });

  it("drops unknown types and refuses clip_skipped from the browser", () => {
    const r = parseFrictionBatch({
      events: [{ type: "nope" }, { type: "clip_skipped", partId: PART }, { type: "stt_failed" }],
    });
    assert.ok(r);
    assert.deepEqual(
      r.events.map((e) => e.type),
      ["stt_failed"],
    );
  });

  it("returns null when nothing is usable", () => {
    assert.equal(parseFrictionBatch(null), null);
    assert.equal(parseFrictionBatch({ events: "x" }), null);
    assert.equal(parseFrictionBatch({ events: [{ type: "nope" }] }), null);
  });

  it("nulls ids that are not UUIDs and bad section numbers", () => {
    const r = parseFrictionBatch({
      platform: "android",
      events: [{ type: "clip_abandoned", partId: "1 OR 1=1", videoId: 5, sectionIndex: -2 }],
    });
    assert.ok(r);
    assert.equal(r.platform, "android");
    assert.equal(r.events[0]!.partId, null);
    assert.equal(r.events[0]!.videoId, null);
    assert.equal(r.events[0]!.sectionIndex, null);
  });

  it("caps the number of events per request", () => {
    const events = Array.from({ length: 50 }, () => ({ type: "stt_failed" }));
    const r = parseFrictionBatch({ events });
    assert.equal(r?.events.length, MAX_FRICTION_EVENTS_PER_REQUEST);
  });
});

describe("cleanFrictionDetail", () => {
  it("keeps short keys with simple values only", () => {
    assert.deepEqual(
      cleanFrictionDetail({ ok: 1, "bad key": 2, nested: { a: 1 }, nan: NaN, s: "x".repeat(500) }),
      { ok: 1, s: "x".repeat(120) },
    );
    assert.equal(cleanFrictionDetail([1, 2]), null);
  });
});

describe("skipFrictionDetail", () => {
  it("records earlier totals and only known session numbers", () => {
    assert.deepEqual(
      skipFrictionDetail({
        priorAttempts: 2,
        priorWrongMoves: 5,
        wasCompleted: false,
        reviewMode: false,
        session: { failedTries: 3.7, msOnClip: 41000, inputMode: "voice", transcript: "secret" },
      }),
      {
        priorAttempts: 2,
        priorWrongMoves: 5,
        wasCompleted: false,
        reviewMode: false,
        failedTries: 3,
        msOnClip: 41000,
        inputMode: "voice",
      },
    );
  });

  it("works without session numbers", () => {
    assert.deepEqual(
      skipFrictionDetail({
        priorAttempts: 0,
        priorWrongMoves: 0,
        wasCompleted: true,
        reviewMode: true,
        session: undefined,
      }),
      { priorAttempts: 0, priorWrongMoves: 0, wasCompleted: true, reviewMode: true },
    );
  });
});

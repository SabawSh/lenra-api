import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mergeTimeline,
  parseTimelineCursor,
  type AdminTimelineItem,
} from "./userTimeline";

function item(key: string, at: string): AdminTimelineItem {
  return { kind: "payment", at, title: key, detail: null, key };
}

test("merges sources newest first", () => {
  const page = mergeTimeline([
    [item("a", "2026-12-01T10:00:00Z"), item("c", "2026-11-01T10:00:00Z")],
    [item("b", "2026-11-15T10:00:00Z")],
  ]);
  assert.deepEqual(page.items.map((i) => i.key), ["a", "b", "c"]);
  assert.equal(page.nextBefore, null);
});

test("cuts to the limit and returns a cursor", () => {
  const page = mergeTimeline(
    [[item("a", "2026-12-03T00:00:00Z"), item("b", "2026-12-02T00:00:00Z"), item("c", "2026-12-01T00:00:00Z")]],
    { limit: 2 },
  );
  assert.deepEqual(page.items.map((i) => i.key), ["a", "b"]);
  assert.equal(page.nextBefore, "2026-12-02T00:00:00Z");
});

test("before= excludes items at or after the cursor", () => {
  const page = mergeTimeline(
    [[item("a", "2026-12-03T00:00:00Z"), item("b", "2026-12-02T00:00:00Z"), item("c", "2026-12-01T00:00:00Z")]],
    { before: "2026-12-02T00:00:00Z" },
  );
  assert.deepEqual(page.items.map((i) => i.key), ["c"]);
});

test("drops duplicates and invalid dates", () => {
  const page = mergeTimeline([
    [item("a", "2026-12-01T00:00:00Z"), item("x", "nope")],
    [item("a", "2026-12-01T00:00:00Z")],
  ]);
  assert.deepEqual(page.items.map((i) => i.key), ["a"]);
});

test("ties are ordered by key so pages are stable", () => {
  const at = "2026-12-01T00:00:00Z";
  const page = mergeTimeline([[item("b", at)], [item("a", at)]]);
  assert.deepEqual(page.items.map((i) => i.key), ["a", "b"]);
});

test("cursor parsing", () => {
  assert.equal(parseTimelineCursor(null), null);
  assert.equal(parseTimelineCursor("garbage"), null);
  assert.equal(
    parseTimelineCursor("2026-12-01T00:00:00Z")?.toISOString(),
    "2026-12-01T00:00:00.000Z",
  );
});

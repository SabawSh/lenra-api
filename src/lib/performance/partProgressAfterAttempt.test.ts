import assert from "node:assert/strict";
import { test } from "node:test";
import { isQualifiedComplete } from "@/lib/skill-engine/domain/progressAccessors";
import {
  bestScoreAfterAttempt,
  completedAtAfterAttempt,
} from "./partProgressAfterAttempt";

const earlier = new Date("2026-12-01T10:00:00Z");
const now = new Date("2026-12-06T10:00:00Z");

test("skipping a solved clip keeps its best score", () => {
  assert.equal(
    bestScoreAfterAttempt({ previousBest: 100, score: 0, skipped: true }),
    100,
  );
});

test("skipping a never-solved clip leaves it at zero", () => {
  assert.equal(
    bestScoreAfterAttempt({ previousBest: undefined, score: 0, skipped: true }),
    0,
  );
  assert.equal(
    bestScoreAfterAttempt({ previousBest: 0, score: 0, skipped: true }),
    0,
  );
});

test("a scored attempt keeps the higher of old and new", () => {
  assert.equal(
    bestScoreAfterAttempt({ previousBest: 80, score: 95, skipped: false }),
    95,
  );
  assert.equal(
    bestScoreAfterAttempt({ previousBest: 95, score: 60, skipped: false }),
    95,
  );
  assert.equal(
    bestScoreAfterAttempt({ previousBest: null, score: 70, skipped: false }),
    70,
  );
});

test("a skip mid-batch keeps the earlier completion date", () => {
  assert.equal(
    completedAtAfterAttempt({
      previousCompletedAt: earlier,
      score: 0,
      sectionEndReach: false,
      now,
    }),
    earlier,
  );
  assert.equal(
    completedAtAfterAttempt({
      previousCompletedAt: null,
      score: 0,
      sectionEndReach: false,
      now,
    }),
    null,
  );
});

test("a solve or the section's last clip stamps completion now", () => {
  for (const [score, sectionEndReach] of [
    [90, false],
    [0, true],
  ] as const) {
    assert.equal(
      completedAtAfterAttempt({ previousCompletedAt: earlier, score, sectionEndReach, now }),
      now,
    );
  }
});

test("a solved clip still counts as complete after it is skipped in review", () => {
  const bestScore = bestScoreAfterAttempt({ previousBest: 100, score: 0, skipped: true });
  const completedAt = completedAtAfterAttempt({
    previousCompletedAt: earlier,
    score: 0,
    sectionEndReach: false,
    now,
  });
  assert.equal(
    isQualifiedComplete({ bestScore, completedAt, attempts: 2, wrongMoves: 0 }),
    true,
  );
});

test("a never-solved clip skipped at the end of a batch is still incomplete", () => {
  const bestScore = bestScoreAfterAttempt({ previousBest: undefined, score: 0, skipped: true });
  const completedAt = completedAtAfterAttempt({
    previousCompletedAt: null,
    score: 0,
    sectionEndReach: true,
    now,
  });
  assert.equal(
    isQualifiedComplete({ bestScore, completedAt, attempts: 1, wrongMoves: 0 }),
    false,
  );
});

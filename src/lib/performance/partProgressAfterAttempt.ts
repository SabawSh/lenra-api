/**
 * How one attempt (scored or skipped) changes a learner's stored part progress.
 *
 * A skip is a failed attempt: it zeroes `last_score` but never erases an
 * earlier solve. A clip only counts toward batch completion while
 * `best_score > 0` and `completed_at` is set (`isQualifiedComplete`), so
 * zeroing the best on skip used to reopen finished batches (e.g. skipping a
 * clip while reviewing a completed batch).
 */

export function bestScoreAfterAttempt(params: {
  previousBest: number | null | undefined;
  score: number;
  skipped: boolean;
}): number {
  const previous = Math.max(0, params.previousBest ?? 0);
  if (params.skipped) return previous;
  return Math.max(previous, params.score);
}

export function completedAtAfterAttempt(params: {
  previousCompletedAt: Date | null | undefined;
  score: number;
  /** Last clip of a section reached: unlocks the section summary even at score 0. */
  sectionEndReach: boolean;
  now: Date;
}): Date | null {
  if (params.score > 0 || params.sectionEndReach) return params.now;
  return params.previousCompletedAt ?? null;
}

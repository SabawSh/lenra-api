/**
 * Free access rules with no database access (unit-tested in trialRules.test.ts).
 *
 * - Accounts created before `LEARNING_TRIAL_SIGNUP_CUTOFF` keep the timed trial
 *   (`LEARNING_TRIAL_DAYS`, default 30).
 * - Everyone without a plan or a running trial gets `FREE_CLIP_LIMIT` clips
 *   (default 10). After that, learning needs a plan.
 */

const DEFAULT_TRIAL_DAYS = 30;
const DEFAULT_FREE_CLIP_LIMIT = 10;
const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(value: Date | string | number): Date {
  if (value instanceof Date) return value;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error("Invalid date value");
  }
  return parsed;
}

/** Free-trial length in days (`LEARNING_TRIAL_DAYS`, default 30). */
export function trialDays(): number {
  const raw = process.env.LEARNING_TRIAL_DAYS?.trim();
  if (!raw) return DEFAULT_TRIAL_DAYS;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) return DEFAULT_TRIAL_DAYS;
  return parsed;
}

/**
 * Accounts created at or after this moment get no timed trial, only the free
 * clips (`LEARNING_TRIAL_SIGNUP_CUTOFF`, ISO date). Unset keeps the timed trial
 * for everyone, so earlier sign-ups keep the trial they were promised.
 */
export function trialSignupCutoff(): Date | null {
  const raw = process.env.LEARNING_TRIAL_SIGNUP_CUTOFF?.trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Clips a learner without a plan may practise (`FREE_CLIP_LIMIT`, default 10). */
export function freeClipLimit(): number {
  const raw = process.env.FREE_CLIP_LIMIT?.trim();
  if (!raw) return DEFAULT_FREE_CLIP_LIMIT;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 0) return DEFAULT_FREE_CLIP_LIMIT;
  return parsed;
}

/** End of the timed trial; equals `createdAt` (no trial) from the sign-up cutoff on. */
export function getTrialEndsAt(
  createdAt: Date | string | number,
  cutoff: Date | null = trialSignupCutoff(),
): Date {
  const created = toDate(createdAt);
  if (cutoff && created.getTime() >= cutoff.getTime()) return created;
  return new Date(created.getTime() + trialDays() * DAY_MS);
}

export function isWithinFreeTrial(
  createdAt: Date | string | number,
  now: Date = new Date(),
): boolean {
  return now.getTime() < getTrialEndsAt(createdAt).getTime();
}

export type FreeClipUsage = {
  limit: number;
  used: number;
  /** Clips already counted (at most `limit`); practising one again uses no extra clip. */
  partIds: string[];
};

export function freeClipUsage(limit: number, practisedPartIds: string[]): FreeClipUsage {
  const partIds = practisedPartIds.slice(0, Math.max(0, limit));
  return { limit, used: partIds.length, partIds };
}

/** True while the user still has free clips left. */
export function hasFreeClipsLeft(usage: FreeClipUsage): boolean {
  return usage.used < usage.limit;
}

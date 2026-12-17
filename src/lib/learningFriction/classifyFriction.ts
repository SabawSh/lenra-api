/**
 * Turns raw learner friction events into the admin "stuck learners" report:
 * one row per learner + clip with the most likely reason, and a microphone
 * summary. Classification happens here, at read time, so changing a rule
 * re-reads old events too. No database access (tested in classifyFriction.test.ts).
 */

export type RawFrictionEvent = {
  userId: string;
  partId: string | null;
  videoId: string | null;
  sectionIndex: number | null;
  type: string;
  detail: Record<string, unknown> | null;
  platform: string | null;
  createdAt: Date;
};

/**
 * Most likely reason, strongest first:
 * - technical: microphone or speech-to-text failed on this clip
 * - stuck: 3+ wrong answers on the clip (could not pass it)
 * - gave_up: skipped or left after trying (1-2 tries)
 * - left: left the clip without trying, after staying on it
 * - skipped_untried: skipped with no try at all (chose not to)
 * - switched_to_drag: only switched from voice to drag mode
 */
export const FRICTION_REASONS = [
  "technical",
  "stuck",
  "gave_up",
  "left",
  "skipped_untried",
  "switched_to_drag",
] as const;
export type FrictionReason = (typeof FRICTION_REASONS)[number];

export const MIC_FRICTION_TYPES = [
  "mic_permission_denied",
  "mic_unavailable",
  "no_speech_repeated",
  "stt_failed",
] as const;

/** Wrong answers that make a clip "stuck". Matches the player's threshold. */
export const STUCK_FAILED_TRIES = 3;

export type ClipFriction = {
  userId: string;
  partId: string;
  videoId: string | null;
  sectionIndex: number | null;
  reason: FrictionReason;
  /** Events on more than one day for this clip. */
  repeated: boolean;
  /** Most wrong answers seen in one go (or earlier attempts at a skip). */
  maxFailedTries: number;
  counts: Record<string, number>;
  platform: string | null;
  firstAt: Date;
  lastAt: Date;
};

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function dayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** A skip of a clip already solved (e.g. while reviewing) is not friction. */
function isReviewSkip(e: RawFrictionEvent): boolean {
  return (
    e.type === "clip_skipped" &&
    (e.detail?.wasCompleted === true || e.detail?.reviewMode === true)
  );
}

function triesIn(e: RawFrictionEvent): number {
  const d = e.detail ?? {};
  return Math.max(
    num(d.failedTries),
    e.type === "clip_skipped" ? num(d.priorAttempts) : 0,
  );
}

function triedIn(e: RawFrictionEvent): boolean {
  const d = e.detail ?? {};
  return (
    triesIn(e) > 0 || num(d.speakingAttempts) > 0 || num(d.priorWrongMoves) > 0
  );
}

/** Reason for one learner's events on one clip, or null when nothing counts. */
export function classifyClipEvents(
  events: readonly RawFrictionEvent[],
): Omit<ClipFriction, "userId" | "partId" | "videoId" | "sectionIndex" | "platform" | "firstAt" | "lastAt"> | null {
  const relevant = events.filter((e) => !isReviewSkip(e));
  if (relevant.length === 0) return null;

  const counts: Record<string, number> = {};
  for (const e of relevant) counts[e.type] = (counts[e.type] ?? 0) + 1;
  const has = (t: string) => (counts[t] ?? 0) > 0;

  const maxFailedTries = Math.max(0, ...relevant.map(triesIn));
  const days = new Set(relevant.map((e) => dayKey(e.createdAt)));

  const leaving = relevant.filter(
    (e) => e.type === "clip_skipped" || e.type === "clip_abandoned",
  );

  let reason: FrictionReason;
  if ((MIC_FRICTION_TYPES as readonly string[]).some(has)) {
    reason = "technical";
  } else if (has("many_failed_tries") || maxFailedTries >= STUCK_FAILED_TRIES) {
    reason = "stuck";
  } else if (leaving.some(triedIn)) {
    reason = "gave_up";
  } else if (has("clip_abandoned")) {
    reason = "left";
  } else if (has("clip_skipped")) {
    reason = "skipped_untried";
  } else {
    reason = "switched_to_drag";
  }

  return { reason, repeated: days.size > 1, maxFailedTries, counts };
}

/** One row per learner + clip, strongest reason first, newest first. */
export function groupClipFriction(
  events: readonly RawFrictionEvent[],
): ClipFriction[] {
  const byClip = new Map<string, RawFrictionEvent[]>();
  for (const e of events) {
    if (!e.partId) continue;
    const key = `${e.userId}|${e.partId}`;
    const list = byClip.get(key);
    if (list) list.push(e);
    else byClip.set(key, [e]);
  }

  const out: ClipFriction[] = [];
  for (const list of byClip.values()) {
    const result = classifyClipEvents(list);
    if (!result) continue;
    const sorted = [...list].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    const first = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    out.push({
      ...result,
      userId: first.userId,
      partId: first.partId!,
      videoId: sorted.find((e) => e.videoId)?.videoId ?? null,
      sectionIndex:
        [...sorted].reverse().find((e) => e.sectionIndex != null)
          ?.sectionIndex ?? null,
      platform: [...sorted].reverse().find((e) => e.platform)?.platform ?? null,
      firstAt: first.createdAt,
      lastAt: last.createdAt,
    });
  }

  const rank = (r: FrictionReason) => FRICTION_REASONS.indexOf(r);
  return out.sort(
    (a, b) =>
      rank(a.reason) - rank(b.reason) ||
      b.lastAt.getTime() - a.lastAt.getTime(),
  );
}

export type MicFrictionGroup = {
  type: string;
  platform: string | null;
  engine: string | null;
  code: string | null;
  count: number;
  userCount: number;
  lastAt: Date;
};

/** Microphone / speech problems grouped by type, platform, engine and code. */
export function summarizeMicFriction(
  events: readonly RawFrictionEvent[],
): MicFrictionGroup[] {
  const groups = new Map<
    string,
    MicFrictionGroup & { users: Set<string> }
  >();
  for (const e of events) {
    if (!(MIC_FRICTION_TYPES as readonly string[]).includes(e.type)) continue;
    const engine = typeof e.detail?.engine === "string" ? e.detail.engine : null;
    const code =
      typeof e.detail?.detail === "string"
        ? e.detail.detail
        : typeof e.detail?.code === "string"
          ? e.detail.code
          : null;
    const key = [e.type, e.platform ?? "", engine ?? "", code ?? ""].join("|");
    const g = groups.get(key);
    if (g) {
      g.count += 1;
      g.users.add(e.userId);
      if (e.createdAt > g.lastAt) g.lastAt = e.createdAt;
    } else {
      groups.set(key, {
        type: e.type,
        platform: e.platform,
        engine,
        code,
        count: 1,
        userCount: 0,
        users: new Set([e.userId]),
        lastAt: e.createdAt,
      });
    }
  }
  return [...groups.values()]
    .map(({ users, ...g }) => ({ ...g, userCount: users.size }))
    .sort((a, b) => b.userCount - a.userCount || b.count - a.count);
}

/**
 * The browser batches friction events and sends them a few seconds after the
 * last one (4 s, or with a beacon when the page hides), and `created_at` is
 * when the server received them. A learner who switches to drag and solves
 * the clip within that delay has a solve time just before the event time.
 * This allowance covers the delay plus a slow network.
 */
export const EVENT_DELIVERY_GRACE_MS = 60_000;

/** Solved after the first struggle (allowing for delivery delay), or still open. */
export function frictionStatus(
  solvedAt: Date | null | undefined,
  firstEventAt: Date,
): "open" | "recovered" {
  if (!solvedAt) return "open";
  return solvedAt.getTime() >= firstEventAt.getTime() - EVENT_DELIVERY_GRACE_MS
    ? "recovered"
    : "open";
}

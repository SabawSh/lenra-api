/**
 * Validates learner friction events (POST /api/learning-events): moments a
 * learner struggles on a clip, for the admin "stuck learners" report.
 * No database access (tested in frictionEventInput.test.ts).
 *
 * Events are only recorded, never used to grade or place tiles. `detail` is a
 * small flat map of numbers and codes: never audio and never what the learner said.
 */
import { isContentIdParam } from "@/lib/ids/contentId";

/** Types the browser may send. `clip_skipped` is written by lenra-api itself. */
export const CLIENT_FRICTION_EVENT_TYPES = [
  "mic_permission_denied",
  "mic_unavailable",
  "no_speech_repeated",
  "stt_failed",
  "many_failed_tries",
  "switched_to_drag",
  "clip_abandoned",
] as const;

export const FRICTION_EVENT_TYPES = [
  ...CLIENT_FRICTION_EVENT_TYPES,
  "clip_skipped",
] as const;
export type FrictionEventType = (typeof FRICTION_EVENT_TYPES)[number];

export const FRICTION_PLATFORMS = ["web", "android", "android-bazaar"] as const;
export type FrictionPlatform = (typeof FRICTION_PLATFORMS)[number];

/** Requests larger than this are refused before parsing. */
export const MAX_FRICTION_BODY_BYTES = 16 * 1024;
/** Events accepted per request; extra ones are dropped. */
export const MAX_FRICTION_EVENTS_PER_REQUEST = 20;

const MAX_DETAIL_KEYS = 12;
const MAX_DETAIL_VALUE = 120;

export type FrictionDetail = Record<string, string | number | boolean>;

export type FrictionEventInput = {
  type: FrictionEventType;
  partId: string | null;
  videoId: string | null;
  sectionIndex: number | null;
  detail: FrictionDetail | null;
};

export type FrictionBatchInput = {
  platform: FrictionPlatform;
  events: FrictionEventInput[];
};

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

function contentId(value: unknown): string | null {
  return typeof value === "string" && isContentIdParam(value) ? value : null;
}

function sectionIndex(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : null;
}

/** Keeps short keys with string / number / boolean values. */
export function cleanFrictionDetail(value: unknown): FrictionDetail | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: FrictionDetail = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_DETAIL_KEYS) break;
    if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key)) continue;
    if (typeof raw === "string") out[key] = raw.slice(0, MAX_DETAIL_VALUE);
    else if (typeof raw === "boolean") out[key] = raw;
    else if (typeof raw === "number" && Number.isFinite(raw)) out[key] = raw;
  }
  return Object.keys(out).length > 0 ? out : null;
}

function parseEvent(value: unknown): FrictionEventInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  const type = pick(record.type, CLIENT_FRICTION_EVENT_TYPES);
  if (!type) return null;
  return {
    type,
    partId: contentId(record.partId),
    videoId: contentId(record.videoId),
    sectionIndex: sectionIndex(record.sectionIndex),
    detail: cleanFrictionDetail(record.detail),
  };
}

/** Returns null when nothing in the request is usable. */
export function parseFrictionBatch(body: unknown): FrictionBatchInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  if (!Array.isArray(record.events)) return null;
  const events = record.events
    .slice(0, MAX_FRICTION_EVENTS_PER_REQUEST)
    .map(parseEvent)
    .filter((e): e is FrictionEventInput => e != null);
  if (events.length === 0) return null;
  return {
    platform: pick(record.platform, FRICTION_PLATFORMS) ?? "web",
    events,
  };
}

/**
 * Detail for the server-written `clip_skipped` event. Earlier totals come from
 * the stored progress row; the session numbers are optional and only present
 * when the player sends them.
 */
export function skipFrictionDetail(params: {
  priorAttempts: number;
  priorWrongMoves: number;
  wasCompleted: boolean;
  reviewMode: boolean;
  session: unknown;
}): FrictionDetail {
  const detail: FrictionDetail = {
    priorAttempts: Math.max(0, Math.floor(params.priorAttempts) || 0),
    priorWrongMoves: Math.max(0, Math.floor(params.priorWrongMoves) || 0),
    wasCompleted: params.wasCompleted,
    reviewMode: params.reviewMode,
  };
  const session = cleanFrictionDetail(params.session);
  if (session) {
    for (const key of ["failedTries", "msOnClip", "inputMode"] as const) {
      const v = session[key];
      if (key === "inputMode") {
        if (v === "voice" || v === "drag") detail.inputMode = v;
      } else if (typeof v === "number" && v >= 0) {
        detail[key] = Math.floor(v);
      }
    }
  }
  return detail;
}

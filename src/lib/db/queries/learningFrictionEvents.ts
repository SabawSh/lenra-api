/**
 * Learner friction events (`learning_friction_events`,
 * migrations/20261212_learning_friction_events.sql).
 */
import { pool } from "@/lib/db/connection";
import type {
  FrictionDetail,
  FrictionEventType,
  FrictionPlatform,
} from "@/lib/learningFriction/frictionEventInput";
import {
  groupClipFriction,
  summarizeMicFriction,
  type ClipFriction,
  type MicFrictionGroup,
  type RawFrictionEvent,
} from "@/lib/learningFriction/classifyFriction";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";

/** Rows older than this are removed. */
export const FRICTION_EVENT_RETENTION_DAYS = 90;
/** Cleanup runs on roughly one insert in this many. */
const CLEANUP_EVERY = 200;

export type FrictionEventRow = {
  type: FrictionEventType;
  partId: string | null;
  videoId: string | null;
  sectionIndex: number | null;
  detail: FrictionDetail | null;
};

/**
 * Episode of each known part. Unknown part ids are left out, so the caller can
 * drop events that point at clips that do not exist.
 */
export async function episodeIdsForParts(
  partIds: readonly string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(partIds)];
  if (unique.length === 0) return out;
  type R = RowDataPacket & { id: string; episode_id: string };
  const [rows] = await pool.execute<R[]>(
    `SELECT CAST(id AS CHAR) AS id, CAST(episode_id AS CHAR) AS episode_id
     FROM parts
     WHERE id IN (${unique.map(() => "?").join(",")})`,
    unique,
  );
  for (const row of rows) out.set(String(row.id), String(row.episode_id));
  return out;
}

export async function insertFrictionEvents(params: {
  userId: string;
  platform: FrictionPlatform | null;
  events: readonly FrictionEventRow[];
}): Promise<void> {
  if (params.events.length === 0) return;

  const episodeByPart = await episodeIdsForParts(
    params.events.flatMap((e) => (e.partId ? [e.partId] : [])),
  );
  // A part id that is not a real clip is dropped, not stored.
  const rows = params.events.filter(
    (e) => e.partId == null || episodeByPart.has(e.partId),
  );
  if (rows.length === 0) return;

  const values: (string | number | null)[] = [];
  for (const e of rows) {
    values.push(
      params.userId,
      e.partId,
      e.videoId,
      e.partId ? (episodeByPart.get(e.partId) ?? null) : null,
      e.sectionIndex,
      e.type,
      e.detail ? JSON.stringify(e.detail) : null,
      params.platform,
    );
  }
  await pool.execute<ResultSetHeader>(
    `INSERT INTO learning_friction_events (
       user_id, part_id, video_id, episode_id, section_index,
       event_type, detail, app_platform
     ) VALUES ${rows.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ")}`,
    values,
  );

  if (Math.random() * CLEANUP_EVERY < 1) {
    await pool
      .execute(
        `DELETE FROM learning_friction_events
         WHERE created_at < UTC_TIMESTAMP(3) - INTERVAL ${FRICTION_EVENT_RETENTION_DAYS} DAY
         LIMIT 5000`,
      )
      .catch((err) => console.error("[learning-events] cleanup failed", err));
  }
}

// ---------------------------------------------------------------------------
// Admin "stuck learners" report
// ---------------------------------------------------------------------------

/** Events read per report; older ones beyond this are left out (`truncated`). */
const MAX_REPORT_EVENTS = 20_000;
/** Rows in the pre-tracking estimate. */
const MAX_ESTIMATE_ROWS = 100;

function parseDetail(value: unknown): Record<string, unknown> | null {
  if (value == null) return null;
  if (typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  if (typeof value !== "string") return null;
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

function clampDays(days: number): number {
  return Math.max(1, Math.min(90, Math.floor(days) || 7));
}

/** Raw events of the last `days` days (optionally one learner), newest first. */
export async function listFrictionEvents(params: {
  days: number;
  userId?: string;
  limit?: number;
}): Promise<{ events: RawFrictionEvent[]; truncated: boolean }> {
  const days = clampDays(params.days);
  const limit = Math.max(1, Math.min(params.limit ?? MAX_REPORT_EVENTS, MAX_REPORT_EVENTS));
  type R = RowDataPacket & {
    user_id: string;
    part_id: string | null;
    video_id: string | null;
    section_index: number | null;
    event_type: string;
    detail: unknown;
    app_platform: string | null;
    created_at: Date;
  };
  const where = params.userId ? "AND user_id = ?" : "";
  const [rows] = await pool.query<R[]>(
    `SELECT CAST(user_id AS CHAR) AS user_id, CAST(part_id AS CHAR) AS part_id,
            CAST(video_id AS CHAR) AS video_id, section_index, event_type,
            detail, app_platform, created_at
     FROM learning_friction_events
     WHERE created_at >= UTC_TIMESTAMP(3) - INTERVAL ${days} DAY ${where}
     ORDER BY created_at DESC
     LIMIT ${limit + 1}`,
    params.userId ? [params.userId] : [],
  );
  return {
    truncated: rows.length > limit,
    events: rows.slice(0, limit).map((r) => ({
      userId: String(r.user_id),
      partId: r.part_id ? String(r.part_id) : null,
      videoId: r.video_id ? String(r.video_id) : null,
      sectionIndex: r.section_index == null ? null : Number(r.section_index),
      type: r.event_type,
      detail: parseDetail(r.detail),
      platform: r.app_platform,
      createdAt: new Date(r.created_at),
    })),
  };
}

type ClipMeta = {
  text: string | null;
  videoId: string | null;
  videoName: string | null;
};

async function clipMeta(partIds: readonly string[]): Promise<Map<string, ClipMeta>> {
  const out = new Map<string, ClipMeta>();
  const unique = [...new Set(partIds)];
  if (unique.length === 0) return out;
  type R = RowDataPacket & {
    id: string;
    text: string | null;
    video_id: string | null;
    video_name: string | null;
  };
  const [rows] = await pool.query<R[]>(
    `SELECT CAST(p.id AS CHAR) AS id, p.text,
            CAST(v.id AS CHAR) AS video_id, v.name AS video_name
     FROM parts p
     LEFT JOIN episodes e ON e.id = p.episode_id
     LEFT JOIN seasons s ON s.id = e.season_id
     LEFT JOIN videos v ON v.id = s.video_id
     WHERE p.id IN (?)`,
    [unique],
  );
  for (const r of rows) {
    out.set(String(r.id), {
      text: r.text,
      videoId: r.video_id ? String(r.video_id) : null,
      videoName: r.video_name,
    });
  }
  return out;
}

async function userLabels(userIds: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const unique = [...new Set(userIds)];
  if (unique.length === 0) return out;
  type R = RowDataPacket & {
    id: string;
    username: string | null;
    name: string | null;
    phone: string | null;
    email: string | null;
  };
  const [rows] = await pool.query<R[]>(
    `SELECT CAST(id AS CHAR) AS id, username, name, phone, email
     FROM users WHERE id IN (?)`,
    [unique],
  );
  for (const r of rows) {
    out.set(String(r.id), r.username ?? r.name ?? r.phone ?? r.email ?? String(r.id));
  }
  return out;
}

/** When each learner + clip was solved (qualified complete), if it was. */
async function solvedAt(
  pairs: readonly { userId: string; partId: string }[],
): Promise<Map<string, Date>> {
  const out = new Map<string, Date>();
  if (pairs.length === 0) return out;
  type R = RowDataPacket & { user_id: string; part_id: string; completed_at: Date };
  const [rows] = await pool.query<R[]>(
    `SELECT CAST(user_id AS CHAR) AS user_id, CAST(part_id AS CHAR) AS part_id, completed_at
     FROM user_part_progress
     WHERE (user_id, part_id) IN (?)
       AND completed_at IS NOT NULL AND best_score > 0`,
    [pairs.map((p) => [p.userId, p.partId])],
  );
  for (const r of rows) {
    out.set(`${r.user_id}|${r.part_id}`, new Date(r.completed_at));
  }
  return out;
}

export type AdminFrictionClip = ClipFriction & {
  userLabel: string;
  partText: string | null;
  videoName: string | null;
  /** Solved after the first struggle (now passed), or still open. */
  status: "open" | "recovered";
};

export type AdminStuckEstimate = {
  userId: string;
  userLabel: string;
  partId: string;
  partText: string | null;
  videoId: string | null;
  videoName: string | null;
  attempts: number;
  wrongMoves: number;
  /** Solved in the end (progress is only saved on a solve or a skip). */
  solved: boolean;
  lastAttemptAt: Date;
};

export type AdminFrictionReport = {
  clips: AdminFrictionClip[];
  mic: MicFrictionGroup[];
  /** From `user_part_progress`, for clips tried before tracking began. */
  estimate: AdminStuckEstimate[];
  truncated: boolean;
};

async function enrichClips(rows: ClipFriction[]): Promise<AdminFrictionClip[]> {
  const [meta, labels, solved] = await Promise.all([
    clipMeta(rows.map((r) => r.partId)),
    userLabels(rows.map((r) => r.userId)),
    solvedAt(rows.map((r) => ({ userId: r.userId, partId: r.partId }))),
  ]);
  return rows.map((r) => {
    const m = meta.get(r.partId);
    const solvedOn = solved.get(`${r.userId}|${r.partId}`);
    return {
      ...r,
      videoId: m?.videoId ?? r.videoId,
      userLabel: labels.get(r.userId) ?? r.userId,
      partText: m?.text ?? null,
      videoName: m?.videoName ?? null,
      status: solvedOn && solvedOn >= r.firstAt ? "recovered" : "open",
    };
  });
}

/**
 * Clips with 3+ wrong moves, before (or outside) event tracking. Progress is
 * only saved on a solve or a skip, so failed tries that were never finished
 * are not in `user_part_progress`; this is a rough look back, not a count.
 */
async function listStuckEstimate(params: {
  days: number;
  exclude: ReadonlySet<string>;
}): Promise<AdminStuckEstimate[]> {
  type R = RowDataPacket & {
    user_id: string;
    part_id: string;
    attempts: number;
    wrong_moves: number;
    solved: number;
    last_attempt_at: Date;
  };
  const [rows] = await pool.query<R[]>(
    `SELECT CAST(user_id AS CHAR) AS user_id, CAST(part_id AS CHAR) AS part_id,
            attempts, wrong_moves, last_attempt_at,
            (completed_at IS NOT NULL AND best_score > 0) AS solved
     FROM user_part_progress
     WHERE wrong_moves >= 3
       AND last_attempt_at >= UTC_TIMESTAMP(3) - INTERVAL ${clampDays(params.days)} DAY
     ORDER BY wrong_moves DESC, last_attempt_at DESC
     LIMIT ${MAX_ESTIMATE_ROWS * 2}`,
  );
  const kept = rows
    .filter((r) => !params.exclude.has(`${r.user_id}|${r.part_id}`))
    .slice(0, MAX_ESTIMATE_ROWS);
  const [meta, labels] = await Promise.all([
    clipMeta(kept.map((r) => String(r.part_id))),
    userLabels(kept.map((r) => String(r.user_id))),
  ]);
  return kept.map((r) => {
    const m = meta.get(String(r.part_id));
    return {
      userId: String(r.user_id),
      userLabel: labels.get(String(r.user_id)) ?? String(r.user_id),
      partId: String(r.part_id),
      partText: m?.text ?? null,
      videoId: m?.videoId ?? null,
      videoName: m?.videoName ?? null,
      attempts: Number(r.attempts),
      wrongMoves: Number(r.wrong_moves),
      solved: Number(r.solved) === 1,
      lastAttemptAt: new Date(r.last_attempt_at),
    };
  });
}

export async function getAdminFrictionReport(params: {
  days: number;
}): Promise<AdminFrictionReport> {
  const { events, truncated } = await listFrictionEvents({ days: params.days });
  const clips = await enrichClips(groupClipFriction(events));
  const estimate = await listStuckEstimate({
    days: params.days,
    exclude: new Set(clips.map((c) => `${c.userId}|${c.partId}`)),
  });
  return { clips, mic: summarizeMicFriction(events), estimate, truncated };
}

/** One learner's struggles (admin user page), strongest reason first. */
export async function listFrictionClipsForUser(
  userId: string,
  days = 90,
): Promise<AdminFrictionClip[]> {
  const { events } = await listFrictionEvents({ days, userId, limit: 2000 });
  return enrichClips(groupClipFriction(events));
}

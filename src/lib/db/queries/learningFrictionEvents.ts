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

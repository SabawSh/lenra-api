import { pool } from "@/lib/db/connection";
import {
  fetchPartRowById,
  fetchPartTranslations,
} from "@/lib/db/queries/videos";
import type { LandingDemoContent } from "@/lib/landing/getLandingDemoContent";
import {
  buildTryContinuePath,
  formatEpisodeLabel,
  isTryClipPlayable,
  type TryVideoType,
} from "@/lib/landing/tryClip";
import type { RowDataPacket } from "mysql2";

export type TryClipContent = LandingDemoContent & {
  videoType: TryVideoType;
  /** Learn path for this clip's episode / movie (needs sign-in). */
  continuePath: string;
  coverUrl: string | null;
};

/** One clip for the public try page, or null when it is not playable. */
export async function getTryClipContent(
  partId: string,
): Promise<TryClipContent | null> {
  const part = await fetchPartRowById(partId);
  if (!part || !isTryClipPlayable(part)) return null;

  type ScopeRow = RowDataPacket & {
    video_id: string;
    video_name: string;
    video_type: TryVideoType;
    cover_url: string | null;
    season_id: string;
    season_num: number;
    episode_id: string;
    episode_num: number;
  };
  const [[scope], translations] = await Promise.all([
    pool
      .execute<ScopeRow[]>(
        `
          SELECT
            CAST(v.id AS CHAR) AS video_id,
            v.name AS video_name,
            v.type AS video_type,
            v.cover_url,
            CAST(s.id AS CHAR) AS season_id,
            s.season_num,
            CAST(e.id AS CHAR) AS episode_id,
            e.episode_num
          FROM parts p
          INNER JOIN episodes e ON e.id = p.episode_id
          INNER JOIN seasons s ON s.id = e.season_id
          INNER JOIN videos v ON v.id = s.video_id
          WHERE p.id = ?
          LIMIT 1
        `,
        [partId],
      )
      .then(([rows]) => rows),
    fetchPartTranslations(partId),
  ]);
  if (!scope) return null;

  const videoType = scope.video_type;
  return {
    part: { ...part, translations },
    videoTitle: scope.video_name,
    episodeLabel: formatEpisodeLabel(
      videoType,
      Number(scope.season_num),
      Number(scope.episode_num),
    ),
    source: "db",
    videoType,
    coverUrl: scope.cover_url,
    continuePath: buildTryContinuePath({
      type: videoType,
      videoId: scope.video_id,
      seasonId: scope.season_id,
      episodeId: scope.episode_id,
      order: part.order,
    }),
  };
}

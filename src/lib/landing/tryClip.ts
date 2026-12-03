/**
 * Public "try this clip" page (frontend `/try/<partId>`): pure rules.
 *
 * Product decision (2026-12-03): any clip that is ready, not retired and has
 * its own media can be tried without an account, so marketing can link any
 * clip. Part ids are UUIDs (not guessable) and the page is noindex.
 */
import type { Part } from "@/types/video";

export type TryVideoType = "series" | "movie" | "documentary";

/** Playable as a public demo: finished, active, has tokens for the puzzle and its own clip. */
export function isTryClipPlayable(part: Part): boolean {
  if (part.processingStatus !== "ready") return false;
  if (part.retiredAt != null) return false;
  if (!part.text?.trim() || !part.tokens?.length) return false;
  return Boolean(part.videoUrl || part.hlsManifestUrl);
}

/** Where "continue this episode" goes after signup (the learn resolver picks the section). */
export function buildTryContinuePath(params: {
  type: TryVideoType;
  videoId: string;
  seasonId: string;
  episodeId: string;
  order: number;
}): string {
  const order = Number.isInteger(params.order) && params.order >= 1 ? params.order : 1;
  if (params.type === "series") {
    return `/learn/series/${params.videoId}/${params.seasonId}/${params.episodeId}?order=${order}`;
  }
  return `/learn/${params.type}/${params.videoId}?order=${order}`;
}

export function formatEpisodeLabel(
  type: TryVideoType,
  seasonNum: number,
  episodeNum: number,
): string {
  if (type !== "series") return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `S${pad(seasonNum)}E${pad(episodeNum)}`;
}

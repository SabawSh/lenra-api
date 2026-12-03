import assert from "node:assert/strict";
import { test } from "node:test";
import type { Part } from "@/types/video";
import {
  buildTryContinuePath,
  formatEpisodeLabel,
  isTryClipPlayable,
} from "./tryClip";

const base = {
  processingStatus: "ready",
  retiredAt: null,
  text: "How you doin'?",
  tokens: [{ text: "How" }],
  videoUrl: null,
  hlsManifestUrl: "https://cdn.example/clip.m3u8",
} as unknown as Part;

test("ready, active clips with media and tokens are playable", () => {
  assert.equal(isTryClipPlayable(base), true);
  assert.equal(isTryClipPlayable({ ...base, hlsManifestUrl: null, videoUrl: "https://cdn/x.mp4" }), true);
});

test("everything else is not", () => {
  assert.equal(isTryClipPlayable({ ...base, processingStatus: "processing" } as Part), false);
  assert.equal(isTryClipPlayable({ ...base, retiredAt: new Date() }), false);
  assert.equal(isTryClipPlayable({ ...base, tokens: [] }), false);
  assert.equal(isTryClipPlayable({ ...base, tokens: null }), false);
  assert.equal(isTryClipPlayable({ ...base, text: "  " }), false);
  assert.equal(isTryClipPlayable({ ...base, hlsManifestUrl: null, videoUrl: null }), false);
});

test("continue path goes to the clip's episode or movie", () => {
  assert.equal(
    buildTryContinuePath({ type: "series", videoId: "v", seasonId: "s", episodeId: "e", order: 7 }),
    "/learn/series/v/s/e?order=7",
  );
  assert.equal(
    buildTryContinuePath({ type: "movie", videoId: "v", seasonId: "s", episodeId: "e", order: 3 }),
    "/learn/movie/v?order=3",
  );
  assert.equal(
    buildTryContinuePath({ type: "documentary", videoId: "v", seasonId: "s", episodeId: "e", order: 0 }),
    "/learn/documentary/v?order=1",
  );
});

test("episode label only for series", () => {
  assert.equal(formatEpisodeLabel("series", 1, 2), "S01E02");
  assert.equal(formatEpisodeLabel("movie", 1, 1), "");
});

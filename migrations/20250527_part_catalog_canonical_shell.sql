-- Canonical part hierarchy: part → episode → season → video
-- Backfill S1E1 shells for standalone titles; analytics view; supporting indexes.

-- ---------------------------------------------------------------------------
-- Indexes (FK columns are indexed in InnoDB; add explicit type lookup index)
-- ---------------------------------------------------------------------------
ALTER TABLE videos
  ADD KEY videos_type_idx (type);

-- ---------------------------------------------------------------------------
-- part_catalog — canonical analytics join surface
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW part_catalog AS
SELECT
  CAST(p.id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS part_id,
  CAST(p.episode_id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS episode_id,
  CAST(s.id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS season_id,
  CAST(v.id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS video_id,
  v.type AS video_type,
  v.name AS video_name,
  s.season_num AS season_num,
  e.episode_num AS episode_num
FROM parts p
INNER JOIN episodes e ON e.id = p.episode_id
INNER JOIN seasons s ON s.id = e.season_id
INNER JOIN videos v ON v.id = s.video_id;

-- ---------------------------------------------------------------------------
-- S1E1 shells for movies / documentaries missing season 1
-- ---------------------------------------------------------------------------
INSERT INTO seasons (id, video_id, season_num, cover_url)
SELECT
  UUID(),
  v.id,
  1,
  NULL
FROM videos v
WHERE v.type IN ('movie', 'documentary')
  AND NOT EXISTS (
    SELECT 1 FROM seasons s
    WHERE s.video_id = v.id AND s.season_num = 1
  );

-- ---------------------------------------------------------------------------
-- Episode 1 for each standalone season 1 without episode 1
-- ---------------------------------------------------------------------------
INSERT INTO episodes (
  id,
  season_id,
  episode_num,
  title,
  description,
  release_at,
  cover_url
)
SELECT
  UUID(),
  s.id,
  1,
  LEFT(v.name, 191),
  NULL,
  v.release_at,
  NULL
FROM seasons s
INNER JOIN videos v ON v.id = s.video_id
WHERE v.type IN ('movie', 'documentary')
  AND s.season_num = 1
  AND NOT EXISTS (
    SELECT 1 FROM episodes e
    WHERE e.season_id = s.id AND e.episode_num = 1
  );

-- ---------------------------------------------------------------------------
-- Reconnect parts on standalone videos that sit outside S1E1 (orphan episodes)
-- ---------------------------------------------------------------------------
UPDATE parts p
INNER JOIN episodes e_old ON e_old.id = p.episode_id
INNER JOIN seasons s_old ON s_old.id = e_old.season_id
INNER JOIN videos v ON v.id = s_old.video_id
INNER JOIN seasons s1 ON s1.video_id = v.id AND s1.season_num = 1
INNER JOIN episodes e1 ON e1.season_id = s1.id AND e1.episode_num = 1
SET p.episode_id = e1.id
WHERE v.type IN ('movie', 'documentary')
  AND (s_old.season_num <> 1 OR e_old.episode_num <> 1);

-- ---------------------------------------------------------------------------
-- Point standalone last-seen bookmarks at canonical S1E1 (was NULL NULL)
-- ---------------------------------------------------------------------------
UPDATE user_video_last_seen uvls
INNER JOIN videos v ON v.id = uvls.video_id
INNER JOIN seasons s ON s.video_id = v.id AND s.season_num = 1
INNER JOIN episodes e ON e.season_id = s.id AND e.episode_num = 1
SET
  uvls.season_id = s.id,
  uvls.episode_id = e.id
WHERE v.type IN ('movie', 'documentary')
  AND uvls.season_id IS NULL
  AND uvls.episode_id IS NULL;

-- ---------------------------------------------------------------------------
-- Backfill saved vocabulary hierarchy from part_catalog where missing
-- ---------------------------------------------------------------------------
UPDATE saved_vocabulary_cards svc
INNER JOIN part_catalog pc ON pc.part_id = svc.clip_id
SET
  svc.episode_id = COALESCE(svc.episode_id, pc.episode_id),
  svc.season_id = COALESCE(svc.season_id, pc.season_id),
  svc.movie_title = pc.video_name
WHERE svc.episode_id IS NULL
   OR svc.season_id IS NULL
   OR svc.movie_title = ''
   OR svc.movie_title = 'Saved scene';

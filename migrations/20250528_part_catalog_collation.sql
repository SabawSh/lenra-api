-- part_catalog CAST columns must match table collation (utf8mb4_unicode_ci).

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

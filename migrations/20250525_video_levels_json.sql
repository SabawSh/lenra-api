-- Store multiple CEFR difficulty levels per video (like genres).
ALTER TABLE videos
  ADD COLUMN levels JSON NOT NULL DEFAULT ('[]') AFTER genres;

UPDATE videos
SET levels = JSON_ARRAY(level)
WHERE level IS NOT NULL AND TRIM(level) != '';

ALTER TABLE videos DROP COLUMN level;

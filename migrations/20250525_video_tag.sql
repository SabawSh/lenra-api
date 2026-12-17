-- Stable CDN / upload identifier derived from video name (e.g. Friends → friends).
ALTER TABLE videos
  ADD COLUMN tag VARCHAR(64) NULL AFTER name;

UPDATE videos
SET tag = LOWER(
  SUBSTRING(
    TRIM(
      BOTH '_'
      FROM REGEXP_REPLACE(
        REGEXP_REPLACE(TRIM(name), '[^a-zA-Z0-9]+', '_'),
        '_+',
        '_'
      )
    ),
    1,
    64
  )
)
WHERE tag IS NULL;

UPDATE videos SET tag = 'media' WHERE tag IS NULL OR tag = '';

ALTER TABLE videos
  MODIFY tag VARCHAR(64) NOT NULL;

ALTER TABLE videos
  ADD UNIQUE KEY videos_tag_unique (tag);

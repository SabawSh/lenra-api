-- Drop denormalized title/type columns; videos + part_catalog are canonical.
-- Idempotent: skips when column already removed.

SET @db = DATABASE();

SET @drop_uvls_type = (
  SELECT IF(
    (
      SELECT COUNT(*)
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db
        AND TABLE_NAME = 'user_video_last_seen'
        AND COLUMN_NAME = 'type'
    ) > 0,
    'ALTER TABLE user_video_last_seen DROP COLUMN type',
    'SELECT 1'
  )
);
PREPARE stmt_uvls_type FROM @drop_uvls_type;
EXECUTE stmt_uvls_type;
DEALLOCATE PREPARE stmt_uvls_type;

SET @drop_svc_movie_title = (
  SELECT IF(
    (
      SELECT COUNT(*)
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = @db
        AND TABLE_NAME = 'saved_vocabulary_cards'
        AND COLUMN_NAME = 'movie_title'
    ) > 0,
    'ALTER TABLE saved_vocabulary_cards DROP COLUMN movie_title',
    'SELECT 1'
  )
);
PREPARE stmt_svc_movie_title FROM @drop_svc_movie_title;
EXECUTE stmt_svc_movie_title;
DEALLOCATE PREPARE stmt_svc_movie_title;

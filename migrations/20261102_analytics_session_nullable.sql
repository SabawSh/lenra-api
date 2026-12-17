-- Allow server-authoritative events without a browser session (e.g. BitPay).
-- Safe to re-run: checks information_schema before altering.

SET @col_nullable := (
  SELECT IS_NULLABLE
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'analytics_events'
    AND COLUMN_NAME = 'session_id'
  LIMIT 1
);

SET @sql := IF(
  @col_nullable = 'NO',
  'ALTER TABLE analytics_events MODIFY session_id CHAR(36) NULL',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

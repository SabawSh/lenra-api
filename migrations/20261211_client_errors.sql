-- Errors the website and the Android app hit in visitors' browsers.
--
-- Sentry's ingest rejects Iranian IPs (browsers and our own servers), so
-- client errors are stored here and shown in the admin panel instead
-- (/admin/client-errors and the user page's "Errors" tab).
--
-- kind: 'js' (uncaught error), 'promise' (unhandled rejection), 'render'
-- (React error boundary), 'video' (playback failed), 'mic' (microphone or
-- speech recognition refused/failed).
-- fingerprint groups the same error: sha1 of kind + name + normalised message
-- + first stack frame.
-- Rows older than 30 days are deleted by lenra-api while inserting.
--
-- Apply BEFORE deploying the API with POST /api/client-errors. Until then the
-- endpoint answers 204 and drops the report.

CREATE TABLE IF NOT EXISTS client_errors (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NULL,
  kind VARCHAR(16) NOT NULL,
  fingerprint CHAR(40) NOT NULL,
  name VARCHAR(120) NULL,
  message VARCHAR(1000) NOT NULL,
  stack TEXT NULL,
  page_url VARCHAR(2048) NULL,
  user_agent VARCHAR(512) NULL,
  app_platform VARCHAR(24) NULL,
  context JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY client_errors_created_at_idx (created_at),
  KEY client_errors_fingerprint_created_at_idx (fingerprint, created_at),
  KEY client_errors_user_id_created_at_idx (user_id, created_at),
  CONSTRAINT client_errors_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Append-only audit log for Adaptive Teacher section-EMA decisions.
CREATE TABLE adaptive_teacher_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  scope_id VARCHAR(191) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  previous_level VARCHAR(64) NOT NULL,
  new_level VARCHAR(64) NOT NULL,
  decision ENUM('UPGRADE', 'DOWNGRADE', 'KEEP') NOT NULL,
  confidence DOUBLE NOT NULL,
  reason VARCHAR(512) NOT NULL,
  metrics JSON NOT NULL,
  model_version VARCHAR(32) NOT NULL,
  notes TEXT NULL,
  PRIMARY KEY (id),
  KEY adaptive_teacher_events_user_created (user_id, created_at DESC),
  CONSTRAINT adaptive_teacher_events_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

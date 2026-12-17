-- In-lesson bug reports with session context for triage.

CREATE TABLE IF NOT EXISTS learning_bug_reports (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  part_id VARCHAR(36) NULL,
  video_id VARCHAR(36) NULL,
  episode_id VARCHAR(36) NULL,
  season_id VARCHAR(36) NULL,
  section_index INT NULL,
  step INT NULL,

  category ENUM(
    'video',
    'subtitle',
    'puzzle',
    'voice',
    'other'
  ) NOT NULL DEFAULT 'other',

  message TEXT NULL,
  page_url VARCHAR(2048) NULL,
  user_agent VARCHAR(512) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  KEY learning_bug_reports_user_id_created_at_idx (user_id, created_at),
  KEY learning_bug_reports_part_id_idx (part_id),

  CONSTRAINT learning_bug_reports_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

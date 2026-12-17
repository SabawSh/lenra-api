-- Persist section-based adaptive teacher skill (EMA updated on section completion).
ALTER TABLE users
  ADD COLUMN overall_skill DOUBLE NULL AFTER english_level;

CREATE TABLE user_adaptive_skill_sections (
  user_id VARCHAR(36) NOT NULL,
  section_key VARCHAR(191) NOT NULL,
  applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (user_id, section_key),

  CONSTRAINT user_adaptive_skill_sections_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Immutable per-user materialized progression sections.
-- Stores canonical atomic membership plus playback/progression unit blueprints.

CREATE TABLE IF NOT EXISTS user_materialized_sections (
  id INT NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  video_id VARCHAR(36) NOT NULL,
  episode_id VARCHAR(36) NULL,
  scope_key VARCHAR(80) NOT NULL,
  section_index INT NOT NULL,
  curriculum_version VARCHAR(64) NOT NULL,
  global_start_index INT NULL,
  global_end_index_exclusive INT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY user_materialized_sections_identity_key (
    user_id,
    scope_key,
    section_index,
    curriculum_version
  ),
  KEY user_materialized_sections_scope_idx (
    user_id,
    scope_key,
    section_index
  ),
  CONSTRAINT user_materialized_sections_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT user_materialized_sections_video_id_fkey
    FOREIGN KEY (video_id)
    REFERENCES videos (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT user_materialized_sections_episode_id_fkey
    FOREIGN KEY (episode_id)
    REFERENCES episodes (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_materialized_section_atomic_parts (
  section_id INT NOT NULL,
  part_order_in_section INT NOT NULL,
  part_id VARCHAR(36) NOT NULL,
  PRIMARY KEY (section_id, part_order_in_section),
  UNIQUE KEY user_materialized_section_atomic_parts_part_key (
    section_id,
    part_id
  ),
  KEY user_materialized_section_atomic_parts_part_id_idx (part_id),
  CONSTRAINT user_materialized_section_atomic_parts_section_id_fkey
    FOREIGN KEY (section_id)
    REFERENCES user_materialized_sections (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT user_materialized_section_atomic_parts_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_materialized_section_learning_unit_parts (
  section_id INT NOT NULL,
  unit_index INT NOT NULL,
  part_order_in_unit INT NOT NULL,
  part_id VARCHAR(36) NOT NULL,
  PRIMARY KEY (section_id, unit_index, part_order_in_unit),
  KEY user_materialized_section_learning_unit_parts_part_id_idx (part_id),
  CONSTRAINT user_materialized_section_learning_unit_parts_section_id_fkey
    FOREIGN KEY (section_id)
    REFERENCES user_materialized_sections (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT user_materialized_section_learning_unit_parts_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_materialized_section_progression_unit_parts (
  section_id INT NOT NULL,
  unit_index INT NOT NULL,
  part_order_in_unit INT NOT NULL,
  part_id VARCHAR(36) NOT NULL,
  PRIMARY KEY (section_id, unit_index, part_order_in_unit),
  KEY user_materialized_section_progression_unit_parts_part_id_idx (part_id),
  CONSTRAINT user_materialized_section_progression_unit_parts_section_id_fkey
    FOREIGN KEY (section_id)
    REFERENCES user_materialized_sections (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT user_materialized_section_progression_unit_parts_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

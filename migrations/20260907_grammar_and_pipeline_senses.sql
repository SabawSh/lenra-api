-- Development content refresh support:
-- 1) Widen dictionary sense ids so pipeline senseId values fit (max ~57 chars).
-- 2) Add minimal grammar concept + part occurrence tables.
-- Prefer: npm run db:migrate:content-refresh

-- dictionary_senses.id / dictionary_examples.dictionary_sense_id → VARCHAR(64)
-- (applied idempotently by scripts/applyContentRefreshMigration.ts)

CREATE TABLE IF NOT EXISTS grammar_concepts (
  id VARCHAR(64) NOT NULL,
  display_name_en VARCHAR(191) NOT NULL,
  display_name_fa VARCHAR(191) NULL,
  category VARCHAR(64) NULL,
  subcategory VARCHAR(64) NULL,
  cefr_min VARCHAR(8) NULL,
  cefr_max VARCHAR(8) NULL,
  teaching_eligible TINYINT(1) NOT NULL DEFAULT 1,
  pedagogical_priority INT NULL,
  explanation_en TEXT NULL,
  explanation_fa TEXT NULL,
  payload_json JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY grammar_concepts_category_idx (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS part_grammar_occurrences (
  id VARCHAR(36) NOT NULL,
  part_id VARCHAR(36) NOT NULL,
  grammar_id VARCHAR(64) NOT NULL,
  evidence_span TEXT NULL,
  confidence DOUBLE NULL,
  source VARCHAR(64) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY part_grammar_occurrences_part_id_idx (part_id),
  KEY part_grammar_occurrences_grammar_id_idx (grammar_id),
  CONSTRAINT part_grammar_occurrences_part_id_fkey
    FOREIGN KEY (part_id) REFERENCES parts (id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT part_grammar_occurrences_grammar_id_fkey
    FOREIGN KEY (grammar_id) REFERENCES grammar_concepts (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS part_vocabulary_occurrences (
  id VARCHAR(36) NOT NULL,
  part_id VARCHAR(36) NOT NULL,
  sense_id VARCHAR(64) NOT NULL,
  surface VARCHAR(191) NULL,
  evidence_span TEXT NULL,
  confidence DOUBLE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY part_vocabulary_occurrences_part_id_idx (part_id),
  KEY part_vocabulary_occurrences_sense_id_idx (sense_id),
  CONSTRAINT part_vocabulary_occurrences_part_id_fkey
    FOREIGN KEY (part_id) REFERENCES parts (id)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

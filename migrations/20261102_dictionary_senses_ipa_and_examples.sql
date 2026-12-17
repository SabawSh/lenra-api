-- Align dictionary_senses / dictionary_examples with lenra-dictionary canonical schema.
-- Required for Learn UI sense lookup (SELECT includes ipa; examples are optional).
-- Safe on fresh installs and existing production DBs (IF NOT EXISTS / guarded ADD).
--
-- Also required by content-pipeline imports that write sense rows with pipeline sense ids
-- (see 20260907_grammar_and_pipeline_senses.sql for VARCHAR(64) id widening).
--
-- Do NOT apply to production from staging validation — ship via normal migrate path.

-- IPA column (missing on some staging DBs created from a truncated senses DDL).
SET @ipa_col := (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'dictionary_senses'
    AND COLUMN_NAME = 'ipa'
);
SET @ipa_sql := IF(
  @ipa_col = 0,
  'ALTER TABLE dictionary_senses ADD COLUMN ipa VARCHAR(128) NULL AFTER cefr_level',
  'SELECT 1'
);
PREPARE stmt FROM @ipa_sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS dictionary_examples (
  id VARCHAR(36) NOT NULL,
  dictionary_sense_id VARCHAR(64) NOT NULL,
  example_order INT NOT NULL DEFAULT 0,
  text_en TEXT NOT NULL,
  text_fa TEXT NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY dictionary_examples_sense_order_key (dictionary_sense_id, example_order),
  KEY dictionary_examples_sense_id_idx (dictionary_sense_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

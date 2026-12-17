-- Personal flashcards (user-owned learning cards, separate from clip-context
-- saved_vocabulary_cards). Safe additive migration — does not alter existing
-- vocabulary / learning tables.

CREATE TABLE IF NOT EXISTS personal_flashcards (
  id VARCHAR(36) NOT NULL,

  user_id VARCHAR(36) NOT NULL,

  normalized_word VARCHAR(191) NOT NULL,
  word VARCHAR(191) NOT NULL,

  meaning TEXT NOT NULL,
  example_sentence TEXT NOT NULL,
  translation TEXT NULL,

  pronunciation_ipa VARCHAR(128) NULL,
  audio_url VARCHAR(2048) NULL,

  dictionary_entry_id VARCHAR(36) NULL,
  dictionary_sense_id VARCHAR(64) NULL,

  image_url VARCHAR(2048) NULL,
  image_source ENUM('none', 'user_upload', 'ai_generated', 'lenra_context')
    NOT NULL DEFAULT 'none',

  notes TEXT NULL,

  source ENUM('lenra_search', 'ai_draft', 'manual', 'from_movies')
    NOT NULL DEFAULT 'manual',
  status ENUM('draft', 'saved') NOT NULL DEFAULT 'saved',

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY personal_flashcards_user_normalized_word_key (
    user_id,
    normalized_word
  ),

  KEY personal_flashcards_user_id_updated_at_idx (user_id, updated_at),
  KEY personal_flashcards_dictionary_entry_id_idx (dictionary_entry_id),

  CONSTRAINT personal_flashcards_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT personal_flashcards_dictionary_entry_id_fkey
    FOREIGN KEY (dictionary_entry_id)
    REFERENCES dictionary_entries (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS personal_flashcard_contexts (
  id VARCHAR(36) NOT NULL,

  flashcard_id VARCHAR(36) NOT NULL,
  part_id VARCHAR(36) NOT NULL,

  sentence_snapshot TEXT NOT NULL,
  translation_snapshot TEXT NULL,
  preview_image_url VARCHAR(2048) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY personal_flashcard_contexts_flashcard_part_key (
    flashcard_id,
    part_id
  ),

  KEY personal_flashcard_contexts_part_id_idx (part_id),

  CONSTRAINT personal_flashcard_contexts_flashcard_id_fkey
    FOREIGN KEY (flashcard_id)
    REFERENCES personal_flashcards (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT personal_flashcard_contexts_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS personal_flashcard_events (
  id BIGINT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,
  flashcard_id VARCHAR(36) NOT NULL,

  event_type ENUM(
    'created',
    'updated',
    'context_attached',
    'clip_encountered',
    'reviewed'
  ) NOT NULL,

  part_id VARCHAR(36) NULL,
  payload_json JSON NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  KEY personal_flashcard_events_user_type_created_idx (
    user_id,
    event_type,
    created_at
  ),
  KEY personal_flashcard_events_flashcard_created_idx (
    flashcard_id,
    created_at
  ),
  KEY personal_flashcard_events_user_part_type_idx (
    user_id,
    part_id,
    event_type
  ),

  CONSTRAINT personal_flashcard_events_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT personal_flashcard_events_flashcard_id_fkey
    FOREIGN KEY (flashcard_id)
    REFERENCES personal_flashcards (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT personal_flashcard_events_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- User vocabulary linked to global dictionary entries (no duplicated dictionary data).

CREATE TABLE IF NOT EXISTS user_vocabulary (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,
  dictionary_entry_id VARCHAR(36) NOT NULL,

  review_state ENUM('new', 'learning', 'review', 'mastered')
    NOT NULL DEFAULT 'new',

  next_review_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  review_count INT NOT NULL DEFAULT 0,

  added_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY user_vocabulary_user_id_dictionary_entry_id_key (
    user_id,
    dictionary_entry_id
  ),

  KEY user_vocabulary_user_id_next_review_at_idx (user_id, next_review_at),

  CONSTRAINT user_vocabulary_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_vocabulary_dictionary_entry_id_fkey
    FOREIGN KEY (dictionary_entry_id)
    REFERENCES dictionary_entries (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

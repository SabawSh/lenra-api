-- =========================================================
-- LENRA FULL UPDATED MYSQL SCHEMA
-- Content-pipeline aware schema
-- HLS + clean clips + AI subtitles + learning metadata
-- =========================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP TABLE IF EXISTS part_vocabulary_occurrences;
DROP TABLE IF EXISTS part_grammar_occurrences;
DROP TABLE IF EXISTS grammar_concepts;
DROP TABLE IF EXISTS personal_flashcard_events;
DROP TABLE IF EXISTS personal_flashcard_contexts;
DROP TABLE IF EXISTS personal_flashcards;
DROP TABLE IF EXISTS push_notification_log;
DROP TABLE IF EXISTS push_subscriptions;
DROP TABLE IF EXISTS user_notification_settings;
DROP TABLE IF EXISTS user_video_last_seen;
DROP TABLE IF EXISTS user_learning_resume;
DROP TABLE IF EXISTS user_vocabulary;
DROP TABLE IF EXISTS saved_vocabulary_cards;
DROP TABLE IF EXISTS part_dictionary_entries;
DROP TABLE IF EXISTS dictionary_generation_jobs;
DROP TABLE IF EXISTS dictionary_entries;
DROP TABLE IF EXISTS user_reminders;
DROP TABLE IF EXISTS user_token_marks;
DROP TABLE IF EXISTS user_part_progress;
DROP TABLE IF EXISTS user_daily_xp;
DROP TABLE IF EXISTS user_daily_learning_time;
DROP TABLE IF EXISTS phone_verifications;
DROP TABLE IF EXISTS user_achievements;
DROP TABLE IF EXISTS achievement_definitions;
DROP TABLE IF EXISTS caption_translations;
DROP TABLE IF EXISTS parts;
DROP TABLE IF EXISTS episodes;
DROP TABLE IF EXISTS seasons;
DROP TABLE IF EXISTS videos;
DROP TABLE IF EXISTS users;

SET FOREIGN_KEY_CHECKS = 1;

-- =========================================================
-- USERS
-- =========================================================

CREATE TABLE users (
  id VARCHAR(36) NOT NULL,

  email VARCHAR(191) NULL,
  name VARCHAR(191) NULL,
  username VARCHAR(191) NULL,

  avatar_url VARCHAR(2048) NULL,

  phone VARCHAR(32) NULL,
  google_id VARCHAR(191) NULL,
  is_site_admin TINYINT(1) NOT NULL DEFAULT 0,

  email_verified_at DATETIME(3) NULL,
  phone_verified_at DATETIME(3) NULL,

  english_level ENUM(
    'beginner',
    'elementary',
    'intermediate',
    'upperIntermediate',
    'advanced'
  ) NULL,

  overall_skill DOUBLE NULL,

  skill_backfill_status ENUM('none', 'in_progress', 'done')
    NOT NULL DEFAULT 'none',

  skill_backfill_expires_at DATETIME(3) NULL,

  native_language VARCHAR(32) NULL,

  content_prefs JSON NOT NULL DEFAULT ('[]'),

  daily_goal_minutes INT NOT NULL DEFAULT 10,

  total_learning_time_ms INT NOT NULL DEFAULT 0,
  xp INT NOT NULL DEFAULT 0,
  level INT NOT NULL DEFAULT 1,

  learning_streak_current INT NOT NULL DEFAULT 0,
  learning_streak_best INT NOT NULL DEFAULT 0,
  last_learning_streak_day_key VARCHAR(32) NULL,
  last_learning_streak_at DATETIME(3) NULL,

  onboarding_completed_at DATETIME(3) NULL,

  terms_accepted_at DATETIME(3) NULL,
  privacy_accepted_at DATETIME(3) NULL,
  legal_version VARCHAR(32) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  last_active DATETIME(3) NULL,
  suspended_at DATETIME(3) NULL,

  PRIMARY KEY (id),

  UNIQUE KEY users_email_key (email),
  UNIQUE KEY users_phone_key (phone),
  UNIQUE KEY users_google_id_key (google_id),
  UNIQUE KEY users_username_key (username)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

-- Verified login providers (Google sub, phone). Username is NOT used for linking.
CREATE TABLE user_auth_methods (
  id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  provider ENUM('google', 'phone') NOT NULL,
  provider_account_id VARCHAR(191) NOT NULL,
  email VARCHAR(191) NULL,
  phone VARCHAR(32) NULL,
  verified_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY user_auth_methods_provider_account_key (provider, provider_account_id),
  KEY user_auth_methods_user_id_idx (user_id),
  CONSTRAINT user_auth_methods_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- VIDEOS
-- =========================================================

CREATE TABLE videos (
  id VARCHAR(36) NOT NULL,

  name VARCHAR(191) NOT NULL,

  /** Stable slug for CDN paths and clip upload matching (e.g. friends, the_pursuit_of_happiness). */
  tag VARCHAR(64) NOT NULL,

  type ENUM(
    'series',
    'movie',
    'documentary'
  ) NOT NULL,

  description TEXT NULL,

  genres JSON NOT NULL DEFAULT ('[]'),

  levels JSON NOT NULL DEFAULT ('[]'),

  release_at DATETIME(3) NOT NULL,

  duration_ms INT NULL,

  imdb_rating DOUBLE NULL,

  is_new TINYINT(1) NOT NULL DEFAULT 1,
  is_liked TINYINT(1) NOT NULL DEFAULT 0,

  cover_url VARCHAR(2048) NULL,

  source_video_url VARCHAR(2048) NULL,
  source_subtitle_url VARCHAR(2048) NULL,

  default_audio_language VARCHAR(16) NOT NULL DEFAULT 'en',

  processing_status ENUM(
    'pending',
    'processing',
    'ready',
    'failed'
  ) NOT NULL DEFAULT 'pending',

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  KEY videos_type_idx (type)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- SEASONS
-- =========================================================

CREATE TABLE seasons (
  id VARCHAR(36) NOT NULL,

  season_num INT NOT NULL,

  cover_url VARCHAR(2048) NULL,

  video_id VARCHAR(36) NOT NULL,

  PRIMARY KEY (id),

  UNIQUE KEY seasons_video_id_season_num_key (
    video_id,
    season_num
  ),

  KEY seasons_video_id_fkey (video_id),

  CONSTRAINT seasons_video_id_fkey
    FOREIGN KEY (video_id)
    REFERENCES videos (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- EPISODES
-- =========================================================

CREATE TABLE episodes (
  id VARCHAR(36) NOT NULL,

  season_id VARCHAR(36) NOT NULL,

  episode_num INT NOT NULL,

  title VARCHAR(191) NOT NULL,

  description TEXT NULL,

  release_at DATETIME(3) NOT NULL,

  duration_ms INT NULL,

  cover_url VARCHAR(2048) NULL,

  source_video_url VARCHAR(2048) NULL,
  source_subtitle_url VARCHAR(2048) NULL,

  processing_status ENUM(
    'pending',
    'processing',
    'ready',
    'failed'
  ) NOT NULL DEFAULT 'pending',

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY episodes_season_id_episode_num_key (
    season_id,
    episode_num
  ),

  KEY episodes_season_id_fkey (season_id),

  CONSTRAINT episodes_season_id_fkey
    FOREIGN KEY (season_id)
    REFERENCES seasons (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- PARTS
-- =========================================================

CREATE TABLE parts (
  id VARCHAR(36) NOT NULL,

  episode_id VARCHAR(36) NOT NULL,

  `order` INT NOT NULL,

  -- Content Pipeline stable identity (nullable until sync). NOT UNIQUE:
  -- identical source text may share one canonical_key across multiple parts.
  canonical_key VARCHAR(64) NULL,

  start_ms INT NOT NULL,
  end_ms INT NOT NULL,
  duration_ms INT NOT NULL,

  speech_start_ms INT NULL,
  speech_end_ms INT NULL,
  speech_duration_ms INT NULL,

  text TEXT NOT NULL,
  normalized_text TEXT NULL,

  sentences JSON NULL,
  tokens JSON NULL,
  subtitles JSON NULL,

  word_count INT NOT NULL DEFAULT 0,
  speech_rate DOUBLE NULL,

  difficulty ENUM(
    'easy',
    'medium',
    'hard'
  ) NOT NULL DEFAULT 'easy',

  difficulty_score INT NULL,

  clip_group_id VARCHAR(64) NULL,

  video_url VARCHAR(2048) NULL,
  hls_manifest_url VARCHAR(2048) NULL,
  thumbnail_url VARCHAR(2048) NULL,

  source_clip_start_ms INT NULL,
  source_clip_end_ms INT NULL,

  processing_status ENUM(
    'pending',
    'processing',
    'ready',
    'failed'
  ) NOT NULL DEFAULT 'pending',

  -- Soft-retire for content sync — NULL means active in learner playlists.
  retired_at DATETIME(3) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY parts_episode_id_order_key (
    episode_id,
    `order`
  ),

  KEY parts_episode_id_fkey (episode_id),

  KEY parts_episode_id_canonical_key_idx (
    episode_id,
    canonical_key
  ),

  KEY parts_canonical_key_idx (
    canonical_key
  ),

  KEY parts_episode_id_retired_at_idx (
    episode_id,
    retired_at
  ),

  KEY parts_difficulty_idx (
    difficulty,
    difficulty_score
  ),

  KEY parts_processing_status_idx (
    processing_status
  ),

  CONSTRAINT parts_episode_id_fkey
    FOREIGN KEY (episode_id)
    REFERENCES episodes (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- TRANSLATIONS
-- =========================================================

CREATE TABLE caption_translations (
  id INT NOT NULL AUTO_INCREMENT,

  part_id VARCHAR(36) NOT NULL,

  language VARCHAR(32) NOT NULL,

  text TEXT NOT NULL,

  translated_sentences JSON NULL,

  provider VARCHAR(191) NULL,
  provider_model VARCHAR(191) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY caption_translations_part_id_language_key (
    part_id,
    language
  ),

  CONSTRAINT caption_translations_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- ACHIEVEMENTS
-- =========================================================

CREATE TABLE achievement_definitions (
  id VARCHAR(191) NOT NULL,

  `key` VARCHAR(191) NOT NULL,

  title VARCHAR(191) NOT NULL,

  description TEXT NOT NULL,

  category ENUM(
    'learning',
    'speaking',
    'vocabulary',
    'consistency',
    'speed',
    'exploration',
    'legendary'
  ) NOT NULL,

  rarity ENUM(
    'common',
    'rare',
    'epic',
    'legendary'
  ) NOT NULL,

  icon VARCHAR(191) NOT NULL,

  xp_reward INT NOT NULL,

  target_value INT NOT NULL,

  tier INT NOT NULL DEFAULT 1,

  next_tier_key VARCHAR(191) NULL,

  related_stat_key VARCHAR(191) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY achievement_definitions_key_key (`key`)

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_achievements (
  id VARCHAR(191) NOT NULL,

  user_id VARCHAR(36) NOT NULL,

  achievement_id VARCHAR(191) NOT NULL,

  progress INT NOT NULL DEFAULT 0,

  completed TINYINT(1) NOT NULL DEFAULT 0,

  completed_at DATETIME(3) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY user_achievements_user_id_achievement_id_key (
    user_id,
    achievement_id
  ),

  CONSTRAINT user_achievements_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_achievements_achievement_id_fkey
    FOREIGN KEY (achievement_id)
    REFERENCES achievement_definitions (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- USER PART PROGRESS
-- =========================================================

CREATE TABLE user_part_progress (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  part_id VARCHAR(36) NOT NULL,

  attempts INT NOT NULL DEFAULT 0,

  wrong_moves INT NOT NULL DEFAULT 0,

  best_score INT NOT NULL DEFAULT 0,

  last_score INT NOT NULL DEFAULT 0,

  accuracy DOUBLE NULL,

  speed DOUBLE NULL,

  duration_sec INT NULL,

  completed_at DATETIME(3) NULL,

  last_attempt_at DATETIME(3) NOT NULL,

  last_sentence_input_mode ENUM(
    'drag',
    'voice'
  ) NULL,

  -- Learner-visible placement when this clip was completed (Recent Activity).
  session_section_index INT NULL,

  visible_unit_step INT NULL,

  xp_earned INT NOT NULL DEFAULT 0,

  PRIMARY KEY (id),

  UNIQUE KEY user_part_progress_user_id_part_id_key (
    user_id,
    part_id
  ),

  KEY idx_user_skill_recent (
    user_id,
    completed_at,
    last_attempt_at
  ),

  CONSTRAINT user_part_progress_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_part_progress_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- TOKEN MARKS
-- =========================================================

CREATE TABLE user_token_marks (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  part_id VARCHAR(36) NOT NULL,

  token VARCHAR(191) NOT NULL,

  token_index INT NOT NULL,

  type ENUM(
    'unknown',
    'confused',
    'starred'
  ) NOT NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY user_token_marks_user_id_part_id_token_index_type_key (
    user_id,
    part_id,
    token_index,
    type
  ),

  CONSTRAINT user_token_marks_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_token_marks_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- PHONE VERIFICATIONS
-- =========================================================

CREATE TABLE phone_verifications (
  id INT NOT NULL AUTO_INCREMENT,

  phone VARCHAR(32) NOT NULL,

  code_hash VARCHAR(191) NOT NULL,

  expires_at DATETIME(3) NOT NULL,

  attempts INT NOT NULL DEFAULT 0,

  consumed_at DATETIME(3) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  KEY phone_verifications_phone_created_at_idx (
    phone,
    created_at
  )

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- USER DAILY LEARNING TIME
-- =========================================================

CREATE TABLE user_daily_learning_time (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  day_key VARCHAR(16) NOT NULL,

  learning_time_ms INT NOT NULL DEFAULT 0,

  PRIMARY KEY (id),

  UNIQUE KEY user_daily_learning_time_user_id_day_key_key (
    user_id,
    day_key
  ),

  CONSTRAINT user_daily_learning_time_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- USER DAILY XP
-- =========================================================

CREATE TABLE user_daily_xp (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  day_key VARCHAR(16) NOT NULL,

  xp INT NOT NULL DEFAULT 0,

  PRIMARY KEY (id),

  UNIQUE KEY user_daily_xp_user_id_day_key_key (
    user_id,
    day_key
  ),

  CONSTRAINT user_daily_xp_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- USER REMINDERS
-- =========================================================

CREATE TABLE user_reminders (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  part_id VARCHAR(36) NOT NULL,

  due_at DATETIME(3) NOT NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY user_reminders_user_id_part_id_key (
    user_id,
    part_id
  ),

  CONSTRAINT user_reminders_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_reminders_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- SUBSCRIPTIONS (BitPay)
-- =========================================================

CREATE TABLE user_subscriptions (
  id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  plan_key VARCHAR(32) NOT NULL,
  status ENUM('active', 'expired', 'cancelled') NOT NULL DEFAULT 'active',
  source ENUM('bitpay', 'admin', 'discount', 'referral', 'bazaar') NOT NULL DEFAULT 'bitpay',
  starts_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  bitpay_trans_id BIGINT UNSIGNED NULL,
  bitpay_get_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY user_subscriptions_bitpay_trans_id_key (bitpay_trans_id),
  KEY user_subscriptions_user_id_expires_at_idx (user_id, expires_at),
  CONSTRAINT user_subscriptions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- WEB PUSH
-- =========================================================

CREATE TABLE push_subscriptions (
  id INT NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  endpoint VARCHAR(2048) NOT NULL,
  p256dh VARCHAR(255) NOT NULL,
  auth VARCHAR(255) NOT NULL,
  platform VARCHAR(64) NULL,
  user_agent VARCHAR(512) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  last_seen_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY push_subscriptions_endpoint_key (endpoint(512)),
  KEY push_subscriptions_user_id_idx (user_id),
  CONSTRAINT push_subscriptions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_notification_settings (
  user_id VARCHAR(36) NOT NULL,
  push_enabled TINYINT(1) NOT NULL DEFAULT 0,
  review_reminders TINYINT(1) NOT NULL DEFAULT 1,
  streak_reminders TINYINT(1) NOT NULL DEFAULT 0,
  marketing TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  CONSTRAINT user_notification_settings_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE push_notification_log (
  id INT NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  notification_key VARCHAR(191) NOT NULL,
  sent_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY push_notification_log_user_key (user_id, notification_key),
  KEY push_notification_log_sent_at_idx (sent_at),
  CONSTRAINT push_notification_log_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- SAVED VOCABULARY CARDS
-- =========================================================

CREATE TABLE saved_vocabulary_cards (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  word VARCHAR(191) NOT NULL,

  normalized_word VARCHAR(191) NOT NULL,

  sentence TEXT NOT NULL,

  translation TEXT NULL,

  subtitle_start_time INT NULL,
  subtitle_end_time INT NULL,

  preview_image VARCHAR(2048) NULL,

  review_strength INT NOT NULL DEFAULT 1,

  next_review_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  last_reviewed_at DATETIME(3) NULL,

  review_count INT NOT NULL DEFAULT 0,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  clip_id VARCHAR(36) NOT NULL,

  episode_id VARCHAR(36) NULL,
  season_id VARCHAR(36) NULL,

  PRIMARY KEY (id),

  UNIQUE KEY saved_vocabulary_cards_user_id_clip_id_normalized_word_key (
    user_id,
    clip_id,
    normalized_word
  ),

  CONSTRAINT saved_vocabulary_cards_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT saved_vocabulary_cards_clip_id_fkey
    FOREIGN KEY (clip_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- GLOBAL DICTIONARY
-- =========================================================

CREATE TABLE dictionary_entries (
  id VARCHAR(36) NOT NULL,

  lemma VARCHAR(191) NOT NULL,
  language VARCHAR(32) NOT NULL DEFAULT 'en',
  entry_type ENUM('word', 'phrase') NOT NULL DEFAULT 'word',

  part_of_speech VARCHAR(32) NULL,
  cefr_level VARCHAR(8) NULL,

  ipa VARCHAR(128) NULL,

  definition_en TEXT NULL,
  definition_fa TEXT NULL,

  examples_json JSON NULL,
  senses_json JSON NULL,

  source VARCHAR(64) NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY dictionary_entries_lemma_language_key (lemma, language),

  KEY dictionary_entries_language_idx (language),
  KEY dictionary_entries_cefr_level_idx (cefr_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE part_dictionary_entries (
  part_id VARCHAR(36) NOT NULL,
  dictionary_entry_id VARCHAR(36) NOT NULL,

  frequency INT NOT NULL DEFAULT 1,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  PRIMARY KEY (part_id, dictionary_entry_id),

  KEY part_dictionary_entries_dictionary_entry_id_idx (dictionary_entry_id),

  CONSTRAINT part_dictionary_entries_part_id_fkey
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT part_dictionary_entries_dictionary_entry_id_fkey
    FOREIGN KEY (dictionary_entry_id)
    REFERENCES dictionary_entries (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE dictionary_generation_jobs (
  id VARCHAR(36) NOT NULL,

  lemma VARCHAR(191) NOT NULL,
  language VARCHAR(32) NOT NULL DEFAULT 'en',

  status ENUM('pending', 'processing', 'completed', 'failed')
    NOT NULL DEFAULT 'pending',

  attempts INT NOT NULL DEFAULT 0,
  last_error TEXT NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  started_at DATETIME(3) NULL,
  completed_at DATETIME(3) NULL,

  PRIMARY KEY (id),

  UNIQUE KEY dictionary_generation_jobs_lemma_language_key (lemma, language),

  KEY dictionary_generation_jobs_status_idx (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE user_vocabulary (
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

-- =========================================================
-- USER VIDEO LAST SEEN
-- =========================================================

CREATE TABLE user_video_last_seen (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  video_id VARCHAR(36) NOT NULL,

  season_id VARCHAR(36) NULL,

  episode_id VARCHAR(36) NULL,

  `order` INT NOT NULL,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY user_video_last_seen_user_id_video_id_key (
    user_id,
    video_id
  ),

  CONSTRAINT user_video_last_seen_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_video_last_seen_video_id_fkey
    FOREIGN KEY (video_id)
    REFERENCES videos (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_video_last_seen_season_id_fkey
    FOREIGN KEY (season_id)
    REFERENCES seasons (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_video_last_seen_episode_id_fkey
    FOREIGN KEY (episode_id)
    REFERENCES episodes (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- USER LEARNING RESUME (Continue Learning journey pointer)
-- =========================================================

CREATE TABLE user_learning_resume (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  video_id VARCHAR(36) NOT NULL,

  season_id VARCHAR(36) NULL,

  episode_id VARCHAR(36) NULL,

  resume_section INT NOT NULL DEFAULT 1,

  resume_part INT NOT NULL DEFAULT 1,

  highest_unlocked_section INT NOT NULL DEFAULT 1,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY user_learning_resume_user_id_video_id_key (
    user_id,
    video_id
  ),

  CONSTRAINT user_learning_resume_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_learning_resume_video_id_fkey
    FOREIGN KEY (video_id)
    REFERENCES videos (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_learning_resume_season_id_fkey
    FOREIGN KEY (season_id)
    REFERENCES seasons (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_learning_resume_episode_id_fkey
    FOREIGN KEY (episode_id)
    REFERENCES episodes (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- GRAMMAR (pipeline import — minimal teaching points)
-- =========================================================

CREATE TABLE grammar_concepts (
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

CREATE TABLE part_grammar_occurrences (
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
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT part_grammar_occurrences_grammar_id_fkey
    FOREIGN KEY (grammar_id)
    REFERENCES grammar_concepts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE part_vocabulary_occurrences (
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
    FOREIGN KEY (part_id)
    REFERENCES parts (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- PERSONAL FLASHCARDS (user-owned; separate from clip cards)
-- =========================================================

CREATE TABLE personal_flashcards (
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

CREATE TABLE personal_flashcard_contexts (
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

CREATE TABLE personal_flashcard_events (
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

-- =========================================================
-- PART CATALOG (analytics join surface)
-- =========================================================

CREATE OR REPLACE VIEW part_catalog AS
SELECT
  CAST(p.id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS part_id,
  CAST(p.episode_id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS episode_id,
  CAST(s.id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS season_id,
  CAST(v.id AS CHAR CHARACTER SET utf8mb4) COLLATE utf8mb4_unicode_ci AS video_id,
  v.type AS video_type,
  v.name AS video_name,
  s.season_num AS season_num,
  e.episode_num AS episode_num
FROM parts p
INNER JOIN episodes e ON e.id = p.episode_id
INNER JOIN seasons s ON s.id = e.season_id
INNER JOIN videos v ON v.id = s.video_id;

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_user_id VARCHAR(36) NULL,
  target_user_id VARCHAR(36) NULL,
  action VARCHAR(64) NOT NULL,
  payload JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY admin_audit_log_target_created_idx (target_user_id, created_at),
  KEY admin_audit_log_admin_created_idx (admin_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Signup attribution (migrations/20261203_user_acquisition.sql)
CREATE TABLE IF NOT EXISTS user_acquisition (
  user_id VARCHAR(36) NOT NULL,
  channel VARCHAR(120) NOT NULL,
  platform ENUM('web', 'android_app') NOT NULL,
  signup_method ENUM('phone', 'google') NOT NULL,
  utm_source VARCHAR(100) NULL,
  utm_medium VARCHAR(100) NULL,
  utm_campaign VARCHAR(100) NULL,
  utm_content VARCHAR(100) NULL,
  ref_code VARCHAR(100) NULL,
  referrer_domain VARCHAR(100) NULL,
  landing_path VARCHAR(200) NULL,
  touched_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  KEY user_acquisition_created_channel_idx (created_at, channel),
  CONSTRAINT user_acquisition_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Invite a friend (migrations/20261203_referrals.sql)
CREATE TABLE IF NOT EXISTS user_invite_codes (
  user_id VARCHAR(36) NOT NULL,
  code VARCHAR(16) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  UNIQUE KEY user_invite_codes_code_key (code),
  CONSTRAINT user_invite_codes_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_referrals (
  invitee_user_id VARCHAR(36) NOT NULL,
  inviter_user_id VARCHAR(36) NOT NULL,
  code VARCHAR(16) NOT NULL,
  status ENUM('pending', 'rewarded') NOT NULL DEFAULT 'pending',
  -- NULL inviter_rewarded_at on a rewarded row: inviter was at the cap.
  invitee_rewarded_at DATETIME(3) NULL,
  inviter_rewarded_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (invitee_user_id),
  KEY user_referrals_inviter_idx (inviter_user_id, status),
  CONSTRAINT user_referrals_invitee_fkey
    FOREIGN KEY (invitee_user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT user_referrals_inviter_fkey
    FOREIGN KEY (inviter_user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =========================================================
-- CLIENT ERRORS (browser / app errors; see migrations/20261211_client_errors.sql)
-- =========================================================

CREATE TABLE client_errors (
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

-- =========================================================
-- LEARNING FRICTION EVENTS (stuck learners report; see migrations/20261212_learning_friction_events.sql)
-- =========================================================
CREATE TABLE learning_friction_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  part_id VARCHAR(36) NULL,
  video_id VARCHAR(36) NULL,
  episode_id VARCHAR(36) NULL,
  section_index INT NULL,
  event_type VARCHAR(32) NOT NULL,
  detail JSON NULL,
  app_platform VARCHAR(24) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY learning_friction_events_user_created_idx (user_id, created_at),
  KEY learning_friction_events_part_type_idx (part_id, event_type),
  KEY learning_friction_events_type_created_idx (event_type, created_at),
  CONSTRAINT learning_friction_events_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- USER NOTIFICATIONS (header bell; see migrations/20261218_user_notifications.sql)
-- ============================================================
CREATE TABLE IF NOT EXISTS user_notifications (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  title VARCHAR(191) NOT NULL,
  body VARCHAR(500) NOT NULL,
  deep_link VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY user_notifications_user_created_idx (user_id, created_at),
  KEY user_notifications_created_idx (created_at),
  CONSTRAINT user_notifications_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

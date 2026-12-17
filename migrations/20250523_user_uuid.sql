-- Migrate users.id and all user_id FKs from INT AUTO_INCREMENT to VARCHAR(36) UUID.
-- Run once against an existing Lenra MySQL database. Fresh installs should use schema.sql.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------------
-- users
-- ---------------------------------------------------------------------------
ALTER TABLE users ADD COLUMN id_new VARCHAR(36) NULL;
UPDATE users SET id_new = LOWER(UUID()) WHERE id_new IS NULL;
ALTER TABLE users MODIFY id_new VARCHAR(36) NOT NULL;

-- ---------------------------------------------------------------------------
-- child tables: add UUID column, backfill, drop FK + old column, rename
-- ---------------------------------------------------------------------------

ALTER TABLE user_achievements ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_achievements t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_achievements DROP FOREIGN KEY user_achievements_user_id_fkey;
ALTER TABLE user_achievements DROP COLUMN user_id;
ALTER TABLE user_achievements CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE user_part_progress ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_part_progress t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_part_progress DROP FOREIGN KEY user_part_progress_user_id_fkey;
ALTER TABLE user_part_progress DROP COLUMN user_id;
ALTER TABLE user_part_progress CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE user_token_marks ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_token_marks t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_token_marks DROP FOREIGN KEY user_token_marks_user_id_fkey;
ALTER TABLE user_token_marks DROP COLUMN user_id;
ALTER TABLE user_token_marks CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE user_daily_learning_time ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_daily_learning_time t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_daily_learning_time DROP FOREIGN KEY user_daily_learning_time_user_id_fkey;
ALTER TABLE user_daily_learning_time DROP COLUMN user_id;
ALTER TABLE user_daily_learning_time CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE user_daily_xp ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_daily_xp t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_daily_xp DROP FOREIGN KEY user_daily_xp_user_id_fkey;
ALTER TABLE user_daily_xp DROP COLUMN user_id;
ALTER TABLE user_daily_xp CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE user_reminders ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_reminders t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_reminders DROP FOREIGN KEY user_reminders_user_id_fkey;
ALTER TABLE user_reminders DROP COLUMN user_id;
ALTER TABLE user_reminders CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE saved_vocabulary_cards ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE saved_vocabulary_cards t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE saved_vocabulary_cards DROP FOREIGN KEY saved_vocabulary_cards_user_id_fkey;
ALTER TABLE saved_vocabulary_cards DROP COLUMN user_id;
ALTER TABLE saved_vocabulary_cards CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE user_video_last_seen ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_video_last_seen t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_video_last_seen DROP FOREIGN KEY user_video_last_seen_user_id_fkey;
ALTER TABLE user_video_last_seen DROP COLUMN user_id;
ALTER TABLE user_video_last_seen CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

-- push tables (may not exist on older DBs — skip errors if missing)
ALTER TABLE push_subscriptions ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE push_subscriptions t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE push_subscriptions DROP FOREIGN KEY push_subscriptions_user_id_fkey;
ALTER TABLE push_subscriptions DROP COLUMN user_id;
ALTER TABLE push_subscriptions CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

ALTER TABLE user_notification_settings ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE user_notification_settings t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE user_notification_settings DROP FOREIGN KEY user_notification_settings_user_id_fkey;
ALTER TABLE user_notification_settings DROP PRIMARY KEY;
ALTER TABLE user_notification_settings DROP COLUMN user_id;
ALTER TABLE user_notification_settings CHANGE user_id_new user_id VARCHAR(36) NOT NULL;
ALTER TABLE user_notification_settings ADD PRIMARY KEY (user_id);

ALTER TABLE push_notification_log ADD COLUMN user_id_new VARCHAR(36) NULL;
UPDATE push_notification_log t
  INNER JOIN users u ON t.user_id = u.id
  SET t.user_id_new = u.id_new;
ALTER TABLE push_notification_log DROP FOREIGN KEY push_notification_log_user_id_fkey;
ALTER TABLE push_notification_log DROP COLUMN user_id;
ALTER TABLE push_notification_log CHANGE user_id_new user_id VARCHAR(36) NOT NULL;

-- ---------------------------------------------------------------------------
-- users: swap primary key (drop AUTO_INCREMENT before DROP PRIMARY KEY)
-- ---------------------------------------------------------------------------
ALTER TABLE users MODIFY id INT NOT NULL;
ALTER TABLE users DROP PRIMARY KEY;
ALTER TABLE users DROP COLUMN id;
ALTER TABLE users CHANGE id_new id VARCHAR(36) NOT NULL;
ALTER TABLE users ADD PRIMARY KEY (id);

-- ---------------------------------------------------------------------------
-- re-create foreign keys
-- ---------------------------------------------------------------------------
ALTER TABLE user_achievements
  ADD CONSTRAINT user_achievements_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_part_progress
  ADD CONSTRAINT user_part_progress_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_token_marks
  ADD CONSTRAINT user_token_marks_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_daily_learning_time
  ADD CONSTRAINT user_daily_learning_time_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_daily_xp
  ADD CONSTRAINT user_daily_xp_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_reminders
  ADD CONSTRAINT user_reminders_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE saved_vocabulary_cards
  ADD CONSTRAINT saved_vocabulary_cards_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_video_last_seen
  ADD CONSTRAINT user_video_last_seen_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE push_subscriptions
  ADD CONSTRAINT push_subscriptions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_notification_settings
  ADD CONSTRAINT user_notification_settings_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE push_notification_log
  ADD CONSTRAINT push_notification_log_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

SET FOREIGN_KEY_CHECKS = 1;

-- Repair user child FKs that drifted to ON DELETE NO ACTION.
-- Admin DELETE FROM users then fails with ER_ROW_IS_REFERENCED (1451) whenever
-- the user has progress / achievements / XP / etc.
-- schema.sql and 20250523_user_uuid.sql both intend CASCADE.
--
-- Orphan child rows (user_id with no matching users.id) must be removed before
-- re-adding the FK; otherwise ADD CONSTRAINT fails with ER_NO_REFERENCED_ROW_2.

DELETE t FROM user_achievements t
  LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL;
DELETE t FROM user_part_progress t
  LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL;
DELETE t FROM user_token_marks t
  LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL;
DELETE t FROM user_daily_learning_time t
  LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL;
DELETE t FROM user_daily_xp t
  LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL;
DELETE t FROM saved_vocabulary_cards t
  LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL;
DELETE t FROM user_video_last_seen t
  LEFT JOIN users u ON u.id = t.user_id WHERE u.id IS NULL;

ALTER TABLE user_achievements
  DROP FOREIGN KEY user_achievements_user_id_fkey;
ALTER TABLE user_achievements
  ADD CONSTRAINT user_achievements_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_part_progress
  DROP FOREIGN KEY user_part_progress_user_id_fkey;
ALTER TABLE user_part_progress
  ADD CONSTRAINT user_part_progress_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_token_marks
  DROP FOREIGN KEY user_token_marks_user_id_fkey;
ALTER TABLE user_token_marks
  ADD CONSTRAINT user_token_marks_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_daily_learning_time
  DROP FOREIGN KEY user_daily_learning_time_user_id_fkey;
ALTER TABLE user_daily_learning_time
  ADD CONSTRAINT user_daily_learning_time_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_daily_xp
  DROP FOREIGN KEY user_daily_xp_user_id_fkey;
ALTER TABLE user_daily_xp
  ADD CONSTRAINT user_daily_xp_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE saved_vocabulary_cards
  DROP FOREIGN KEY saved_vocabulary_cards_user_id_fkey;
ALTER TABLE saved_vocabulary_cards
  ADD CONSTRAINT saved_vocabulary_cards_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE user_video_last_seen
  DROP FOREIGN KEY user_video_last_seen_user_id_fkey;
ALTER TABLE user_video_last_seen
  ADD CONSTRAINT user_video_last_seen_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE ON UPDATE CASCADE;

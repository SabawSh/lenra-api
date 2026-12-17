-- Cumulative wrong moves per part (lifetime across sessions) for mastery-based skill calibration.
ALTER TABLE user_part_progress
  ADD COLUMN wrong_moves INT NOT NULL DEFAULT 0 AFTER attempts;

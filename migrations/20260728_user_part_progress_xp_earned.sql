-- Persist clip XP at award time so section summary reads actual earned XP.
ALTER TABLE user_part_progress
  ADD COLUMN xp_earned INT NOT NULL DEFAULT 0 AFTER visible_unit_step;

-- Legacy rows: estimate first-award XP from stored score/metrics (one-time backfill).
UPDATE user_part_progress
SET xp_earned = CASE
  WHEN best_score <= 0 THEN 0
  WHEN last_sentence_input_mode = 'voice'
    AND best_score >= 100
    AND wrong_moves = 0
    AND accuracy IS NOT NULL
    AND speed IS NOT NULL
    AND ROUND(GREATEST(0, LEAST(1, accuracy)) * 100) = 100
    AND ROUND(GREATEST(0, LEAST(1, speed)) * 100) = 100
    THEN 12
  WHEN best_score >= 85 THEN 10
  WHEN best_score >= 70 THEN 7
  WHEN best_score >= 50 THEN 4
  WHEN best_score > 0 THEN 2
  ELSE 0
END
WHERE xp_earned = 0
  AND completed_at IS NOT NULL;

-- Rolling 24h streak window: track last qualifying study time.
ALTER TABLE users
  ADD COLUMN last_learning_streak_at DATETIME(3) NULL
  AFTER last_learning_streak_day_key;

UPDATE users u
SET last_learning_streak_at = (
  SELECT MAX(upp.last_attempt_at)
  FROM user_part_progress upp
  WHERE upp.user_id = u.id
)
WHERE u.last_learning_streak_at IS NULL
  AND u.learning_streak_current > 0;

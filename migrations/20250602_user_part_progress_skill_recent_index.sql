-- Speed up recent completed-part lookups for overall skill (user_id + sort by last_attempt_at).
CREATE INDEX idx_user_skill_recent
ON user_part_progress (
  user_id,
  completed_at,
  last_attempt_at
);

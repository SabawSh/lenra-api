-- Repair rows corrupted when unlockAtLeast was written as "completed section"
-- instead of "newly unlocked section" (completed + 1). That left
-- resume_section > highest_unlocked_section (e.g. resume=12, unlock=11).
--
-- highest_unlocked_section = highest playable unlocked section.
-- A learner cannot resume into a locked section, so unlock must be ≥ resume.

UPDATE user_learning_resume
SET
  highest_unlocked_section = resume_section,
  updated_at = CURRENT_TIMESTAMP(3)
WHERE highest_unlocked_section < resume_section;

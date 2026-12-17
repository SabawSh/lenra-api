-- Race-safe one-time skill backfill (checked before EMA catch-up runs).
ALTER TABLE users
  ADD COLUMN skill_backfill_status ENUM('none', 'in_progress', 'done')
    NOT NULL DEFAULT 'none'
    AFTER overall_skill;

-- TTL for skill backfill lock (stale in_progress locks expire after 60s).
ALTER TABLE users
  ADD COLUMN skill_backfill_expires_at DATETIME(3) NULL
    AFTER skill_backfill_status;

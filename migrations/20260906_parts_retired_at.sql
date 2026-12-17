-- Phase 2: soft-retire parts without hard DELETE (preserve learner FKs).
-- Additive / non-destructive.

ALTER TABLE parts
  ADD COLUMN retired_at DATETIME(3) NULL
    AFTER processing_status;

CREATE INDEX parts_episode_id_retired_at_idx
  ON parts (episode_id, retired_at);

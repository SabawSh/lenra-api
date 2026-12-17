-- Phase 1: persistent Content Pipeline identity on parts.
-- Additive / non-destructive. Does NOT regenerate parts.id or touch FKs.
--
-- canonical_key is intentionally NOT UNIQUE:
-- the pipeline may emit the same canonicalKey for identical text in multiple
-- runtime clips (e.g. ~800 unique keys across ~810 clips). Multiple parts
-- rows may therefore share one canonical_key (even within one episode).

ALTER TABLE parts
  ADD COLUMN canonical_key VARCHAR(64) NULL
    AFTER `order`;

-- Episode-scoped lookup for future sync (episodeId + canonicalKey → part(s)).
CREATE INDEX parts_episode_id_canonical_key_idx
  ON parts (episode_id, canonical_key);

-- Global lookup when episode scope is not yet known.
CREATE INDEX parts_canonical_key_idx
  ON parts (canonical_key);

-- Dual timeline for parts: playback (start_ms/end_ms/duration_ms) + speech (speech_*).
-- Mirrors lenra-content-pipeline/scripts/migrations/20250606_parts_speech_timing.sql

ALTER TABLE parts
  ADD COLUMN speech_start_ms INT NULL AFTER duration_ms,
  ADD COLUMN speech_end_ms INT NULL AFTER speech_start_ms,
  ADD COLUMN speech_duration_ms INT NULL AFTER speech_end_ms;

UPDATE parts
SET
  speech_start_ms = start_ms,
  speech_end_ms = end_ms,
  speech_duration_ms = duration_ms
WHERE speech_start_ms IS NULL;

UPDATE parts
SET
  start_ms = source_clip_start_ms,
  end_ms = source_clip_end_ms,
  duration_ms = GREATEST(1, source_clip_end_ms - source_clip_start_ms)
WHERE source_clip_start_ms IS NOT NULL
  AND source_clip_end_ms IS NOT NULL
  AND source_clip_end_ms > source_clip_start_ms;

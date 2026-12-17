-- Explicit word vs phrase classification for dictionary entries.
-- Existing rows default to 'word'; phrase entries are set by the content pipeline.
ALTER TABLE dictionary_entries
  ADD COLUMN entry_type ENUM('word', 'phrase') NOT NULL DEFAULT 'word'
  AFTER language;

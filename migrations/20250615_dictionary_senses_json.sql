-- Multi-sense dictionary entries (Cambridge/Oxford-style learner dictionary)
ALTER TABLE dictionary_entries
  ADD COLUMN senses_json JSON NULL AFTER examples_json;

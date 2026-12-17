-- Learner-visible placement at completion time (Recent Activity / no read-time catalog).
ALTER TABLE user_part_progress
  ADD COLUMN session_section_index INT NULL AFTER last_sentence_input_mode,
  ADD COLUMN visible_unit_step INT NULL AFTER session_section_index;

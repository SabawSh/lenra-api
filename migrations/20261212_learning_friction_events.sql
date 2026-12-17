-- Moments where a learner struggles on a clip, for the admin "stuck learners"
-- report: microphone problems, many failed tries, skipped clips, clips left
-- half done, and so on.
--
-- event_type values:
--   mic_permission_denied  microphone permission refused
--   mic_unavailable        microphone busy / missing, or no speech service
--   no_speech_repeated     several "no speech heard" in a row on one clip
--   stt_failed             every speech-to-text engine failed
--   many_failed_tries      3 wrong full-line answers on one clip
--   switched_to_drag       left voice mode for drag mode mid-clip
--   clip_abandoned         left the page with the clip neither solved nor skipped
--   clip_skipped           skipped the clip (written by lenra-api on POST /api/performance)
--
-- detail holds a small flat map of numbers and codes (tries, ms on clip, error
-- code). Never audio, and never what the learner said.
-- Rows older than 90 days are deleted by lenra-api while inserting.
--
-- Apply BEFORE deploying the API with POST /api/learning-events. Until then the
-- endpoint answers 204 and drops the events.

CREATE TABLE IF NOT EXISTS learning_friction_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  part_id VARCHAR(36) NULL,
  video_id VARCHAR(36) NULL,
  episode_id VARCHAR(36) NULL,
  section_index INT NULL,
  event_type VARCHAR(32) NOT NULL,
  detail JSON NULL,
  app_platform VARCHAR(24) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY learning_friction_events_user_created_idx (user_id, created_at),
  KEY learning_friction_events_part_type_idx (part_id, event_type),
  KEY learning_friction_events_type_created_idx (event_type, created_at),
  CONSTRAINT learning_friction_events_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Dedicated Continue Learning pointer — independent of UI last-seen bookmarks.
-- Only advanced by real progression (complete / next / section advance).
-- Never overwritten by review, library, search, or arbitrary section visits.

CREATE TABLE IF NOT EXISTS user_learning_resume (
  id INT NOT NULL AUTO_INCREMENT,

  user_id VARCHAR(36) NOT NULL,

  video_id VARCHAR(36) NOT NULL,

  season_id VARCHAR(36) NULL,

  episode_id VARCHAR(36) NULL,

  resume_section INT NOT NULL DEFAULT 1,

  resume_part INT NOT NULL DEFAULT 1,

  highest_unlocked_section INT NOT NULL DEFAULT 1,

  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),

  PRIMARY KEY (id),

  UNIQUE KEY user_learning_resume_user_id_video_id_key (
    user_id,
    video_id
  ),

  CONSTRAINT user_learning_resume_user_id_fkey
    FOREIGN KEY (user_id)
    REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_learning_resume_video_id_fkey
    FOREIGN KEY (video_id)
    REFERENCES videos (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_learning_resume_season_id_fkey
    FOREIGN KEY (season_id)
    REFERENCES seasons (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,

  CONSTRAINT user_learning_resume_episode_id_fkey
    FOREIGN KEY (episode_id)
    REFERENCES episodes (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE

) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One-time backfill from UI bookmarks (best available seed).
-- Skip orphaned last_seen rows (missing user/video/season/episode).
INSERT INTO user_learning_resume (
  user_id,
  video_id,
  season_id,
  episode_id,
  resume_section,
  resume_part,
  highest_unlocked_section,
  created_at,
  updated_at
)
SELECT
  uvls.user_id,
  uvls.video_id,
  uvls.season_id,
  uvls.episode_id,
  GREATEST(1, FLOOR((uvls.`order` - 1) / 10) + 1) AS resume_section,
  GREATEST(1, ((uvls.`order` - 1) % 10) + 1) AS resume_part,
  GREATEST(1, FLOOR((uvls.`order` - 1) / 10) + 1) AS highest_unlocked_section,
  uvls.created_at,
  uvls.updated_at
FROM user_video_last_seen uvls
INNER JOIN users u ON u.id = uvls.user_id
INNER JOIN videos v ON v.id = uvls.video_id
LEFT JOIN seasons s ON s.id = uvls.season_id
LEFT JOIN episodes e ON e.id = uvls.episode_id
WHERE (uvls.season_id IS NULL OR s.id IS NOT NULL)
  AND (uvls.episode_id IS NULL OR e.id IS NOT NULL)
ON DUPLICATE KEY UPDATE
  user_id = user_learning_resume.user_id;

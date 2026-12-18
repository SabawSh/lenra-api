-- In-app notification list (the bell in the header). Every reminder the
-- scheduler sends is also kept here, so the learner can see it in the app
-- and mark it read. Rows older than 60 days are pruned by the scheduler.

CREATE TABLE IF NOT EXISTS user_notifications (
  id BIGINT NOT NULL AUTO_INCREMENT,
  user_id VARCHAR(36) NOT NULL,
  kind VARCHAR(32) NOT NULL,
  title VARCHAR(191) NOT NULL,
  body VARCHAR(500) NOT NULL,
  deep_link VARCHAR(255) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  read_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  KEY user_notifications_user_created_idx (user_id, created_at),
  KEY user_notifications_created_idx (created_at),
  CONSTRAINT user_notifications_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

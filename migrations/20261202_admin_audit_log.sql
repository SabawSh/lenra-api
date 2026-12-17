-- Minimal log of sensitive admin actions on user accounts (plans, edits,
-- admin flag, suspension, deletion). target_user_id has no FK so entries
-- survive the user being deleted.

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  admin_user_id VARCHAR(36) NULL,
  target_user_id VARCHAR(36) NULL,
  action VARCHAR(64) NOT NULL,
  payload JSON NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  KEY admin_audit_log_target_created_idx (target_user_id, created_at),
  KEY admin_audit_log_admin_created_idx (admin_user_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

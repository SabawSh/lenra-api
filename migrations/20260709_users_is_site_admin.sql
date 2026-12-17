-- Explicit site admin flag on users

ALTER TABLE users
  ADD COLUMN is_site_admin TINYINT(1) NOT NULL DEFAULT 0 AFTER google_id;


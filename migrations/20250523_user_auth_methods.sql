-- Provider-based login methods (Google sub, verified phone).
-- Backfills from legacy users.google_id / users.phone columns.
-- Safe to run on DBs that already have users; skips duplicate auth rows.

CREATE TABLE IF NOT EXISTS user_auth_methods (
  id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  provider ENUM('google', 'phone') NOT NULL,
  provider_account_id VARCHAR(191) NOT NULL,
  email VARCHAR(191) NULL,
  phone VARCHAR(32) NULL,
  verified_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY user_auth_methods_provider_account_key (provider, provider_account_id),
  KEY user_auth_methods_user_id_idx (user_id),
  CONSTRAINT user_auth_methods_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Google accounts (stable sub in provider_account_id, not email)
INSERT INTO user_auth_methods (id, user_id, provider, provider_account_id, email, phone, verified_at, created_at)
SELECT
  UUID(),
  u.id,
  'google',
  u.google_id,
  u.email,
  NULL,
  COALESCE(u.email_verified_at, u.created_at),
  u.created_at
FROM users u
WHERE u.google_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM user_auth_methods m
    WHERE m.provider = 'google' AND m.provider_account_id = u.google_id
  );

-- Verified phone logins
INSERT INTO user_auth_methods (id, user_id, provider, provider_account_id, email, phone, verified_at, created_at)
SELECT
  UUID(),
  u.id,
  'phone',
  u.phone,
  NULL,
  u.phone,
  COALESCE(u.phone_verified_at, u.created_at),
  u.created_at
FROM users u
WHERE u.phone IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM user_auth_methods m
    WHERE m.provider = 'phone' AND m.provider_account_id = u.phone
  );

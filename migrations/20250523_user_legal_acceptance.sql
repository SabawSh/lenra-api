-- Terms / privacy acceptance tracking on users (LEGAL_VERSION=v1).
ALTER TABLE users
  ADD COLUMN terms_accepted_at DATETIME(3) NULL AFTER onboarding_completed_at,
  ADD COLUMN privacy_accepted_at DATETIME(3) NULL AFTER terms_accepted_at,
  ADD COLUMN legal_version VARCHAR(32) NULL AFTER privacy_accepted_at;

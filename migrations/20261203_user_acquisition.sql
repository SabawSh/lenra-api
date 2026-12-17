-- Signup attribution: where each new account came from (campaign link,
-- referral code, external referrer, Android app). Written once by lenra-api
-- when the account is created, from the `lenra_acq` cookie that the frontend
-- middleware sets. lenra-api checks for the table first, so it is safe to
-- deploy the code before this runs (attribution is simply not recorded).

CREATE TABLE IF NOT EXISTS user_acquisition (
  user_id VARCHAR(36) NOT NULL,
  channel VARCHAR(120) NOT NULL,
  platform ENUM('web', 'android_app') NOT NULL,
  signup_method ENUM('phone', 'google') NOT NULL,
  utm_source VARCHAR(100) NULL,
  utm_medium VARCHAR(100) NULL,
  utm_campaign VARCHAR(100) NULL,
  utm_content VARCHAR(100) NULL,
  ref_code VARCHAR(100) NULL,
  referrer_domain VARCHAR(100) NULL,
  landing_path VARCHAR(200) NULL,
  touched_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  KEY user_acquisition_created_channel_idx (created_at, channel),
  CONSTRAINT user_acquisition_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

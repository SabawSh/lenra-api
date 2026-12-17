-- Invite a friend. Each learner gets one invite code (link: lenra.ir/?ref=<code>).
-- A friend who signs up with it gets a `user_referrals` row; once the friend
-- has studied on 2 different days, both get 7 days of premium (a
-- user_subscriptions row with source 'referral'). Rules:
-- lenra-api src/lib/referrals/referralRules.ts. The API checks for these
-- tables first, so it is safe to deploy the code before this runs.

CREATE TABLE IF NOT EXISTS user_invite_codes (
  user_id VARCHAR(36) NOT NULL,
  code VARCHAR(16) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (user_id),
  UNIQUE KEY user_invite_codes_code_key (code),
  CONSTRAINT user_invite_codes_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_referrals (
  invitee_user_id VARCHAR(36) NOT NULL,
  inviter_user_id VARCHAR(36) NOT NULL,
  code VARCHAR(16) NOT NULL,
  status ENUM('pending', 'rewarded') NOT NULL DEFAULT 'pending',
  -- NULL inviter_rewarded_at on a rewarded row: inviter was at the cap.
  invitee_rewarded_at DATETIME(3) NULL,
  inviter_rewarded_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (invitee_user_id),
  KEY user_referrals_inviter_idx (inviter_user_id, status),
  CONSTRAINT user_referrals_invitee_fkey
    FOREIGN KEY (invitee_user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE,
  CONSTRAINT user_referrals_inviter_fkey
    FOREIGN KEY (inviter_user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reward days are ordinary subscription rows, marked as referrals.
ALTER TABLE user_subscriptions
  MODIFY COLUMN source ENUM('bitpay', 'admin', 'discount', 'referral') NOT NULL DEFAULT 'bitpay';

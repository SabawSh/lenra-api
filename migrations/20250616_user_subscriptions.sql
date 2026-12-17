-- User paid subscriptions (BitPay)
CREATE TABLE IF NOT EXISTS user_subscriptions (
  id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  plan_key VARCHAR(32) NOT NULL,
  status ENUM('active', 'expired', 'cancelled') NOT NULL DEFAULT 'active',
  starts_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  bitpay_trans_id BIGINT UNSIGNED NULL,
  bitpay_get_id BIGINT UNSIGNED NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY user_subscriptions_bitpay_trans_id_key (bitpay_trans_id),
  KEY user_subscriptions_user_id_expires_at_idx (user_id, expires_at),
  CONSTRAINT user_subscriptions_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

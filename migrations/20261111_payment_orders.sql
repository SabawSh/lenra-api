-- Server-side checkout orders.
--
-- Every checkout creates one row that pins the user, plan and the exact amount
-- sent to the gateway. The BitPay callback loads the order and only activates
-- a subscription when the gateway's verify result matches it (same id_get,
-- amount and factorId), so a cheap payment can no longer unlock an expensive
-- plan.
--
-- Apply BEFORE deploying the API that writes to it. Until then the API falls
-- back to the old plan-based checkout (with the amount check).

CREATE TABLE IF NOT EXISTS payment_orders (
  id VARCHAR(36) NOT NULL,
  user_id VARCHAR(36) NOT NULL,
  plan_key VARCHAR(32) NOT NULL,
  provider ENUM('bitpay', 'free') NOT NULL DEFAULT 'bitpay',
  status ENUM('pending', 'paid', 'failed') NOT NULL DEFAULT 'pending',
  list_amount_rial INT UNSIGNED NOT NULL,
  discount_amount_rial INT UNSIGNED NOT NULL DEFAULT 0,
  amount_rial INT UNSIGNED NOT NULL,
  factor_id BIGINT UNSIGNED NOT NULL,
  bitpay_get_id BIGINT UNSIGNED NULL,
  bitpay_trans_id BIGINT UNSIGNED NULL,
  bitpay_status INT NULL,
  subscription_id VARCHAR(36) NULL,
  paid_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY payment_orders_factor_id_key (factor_id),
  UNIQUE KEY payment_orders_bitpay_trans_id_key (bitpay_trans_id),
  KEY payment_orders_user_id_status_idx (user_id, status),
  KEY payment_orders_status_created_at_idx (status, created_at),
  CONSTRAINT payment_orders_user_id_fkey
    FOREIGN KEY (user_id) REFERENCES users (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

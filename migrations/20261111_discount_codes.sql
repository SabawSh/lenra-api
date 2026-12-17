-- Discount codes (campaigns, gifts, 100% free codes).
--
-- Requires 20261111_payment_orders.sql. Apply both BEFORE deploying the API.
--
-- discount_type = 'percent' -> discount_value is 1..100
-- discount_type = 'fixed'   -> discount_value is an amount in TOMAN
-- plan_keys NULL means every plan; otherwise a comma list such as
-- 'every6Months,yearly'.
-- redemption_count is bumped once per paid (or free) order that used the code.

CREATE TABLE IF NOT EXISTS discount_codes (
  id VARCHAR(36) NOT NULL,
  code VARCHAR(32) NOT NULL,
  description VARCHAR(255) NULL,
  discount_type ENUM('percent', 'fixed') NOT NULL,
  discount_value INT UNSIGNED NOT NULL,
  plan_keys VARCHAR(128) NULL,
  starts_at DATETIME(3) NULL,
  ends_at DATETIME(3) NULL,
  max_redemptions INT UNSIGNED NULL,
  max_per_user INT UNSIGNED NOT NULL DEFAULT 1,
  first_purchase_only TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  redemption_count INT UNSIGNED NOT NULL DEFAULT 0,
  created_by VARCHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY discount_codes_code_key (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE payment_orders
  ADD COLUMN discount_code_id VARCHAR(36) NULL AFTER amount_rial,
  ADD COLUMN discount_code VARCHAR(32) NULL AFTER discount_code_id,
  ADD KEY payment_orders_discount_code_id_status_idx (discount_code_id, status),
  ADD CONSTRAINT payment_orders_discount_code_id_fkey
    FOREIGN KEY (discount_code_id) REFERENCES discount_codes (id)
    ON DELETE SET NULL
    ON UPDATE CASCADE;

-- 100% codes activate a subscription without the gateway.
ALTER TABLE user_subscriptions
  MODIFY COLUMN source ENUM('bitpay', 'admin', 'discount') NOT NULL DEFAULT 'bitpay';

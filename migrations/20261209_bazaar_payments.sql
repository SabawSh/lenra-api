-- Cafe Bazaar in-app billing.
--
-- The Bazaar build of the Android app sells each plan as a Bazaar in-app
-- product. Its orders live in payment_orders with provider 'bazaar'; the
-- purchase token Bazaar confirmed is stored once (unique), so one purchase
-- can never activate two plans. The plan itself is a user_subscriptions row
-- with source 'bazaar'.
--
-- Apply BEFORE deploying the API with /api/payments/bazaar/*. BitPay keeps
-- working either way.

ALTER TABLE payment_orders
  MODIFY COLUMN provider ENUM('bitpay', 'free', 'bazaar') NOT NULL DEFAULT 'bitpay',
  ADD COLUMN bazaar_product_id VARCHAR(64) NULL AFTER bitpay_status,
  ADD COLUMN bazaar_purchase_token VARCHAR(255) NULL AFTER bazaar_product_id,
  ADD UNIQUE KEY payment_orders_bazaar_purchase_token_key (bazaar_purchase_token);

ALTER TABLE user_subscriptions
  MODIFY COLUMN source ENUM('bitpay', 'admin', 'discount', 'referral', 'bazaar') NOT NULL DEFAULT 'bitpay';

-- Admin-granted subscriptions vs BitPay subscriptions

ALTER TABLE user_subscriptions
  ADD COLUMN source ENUM('bitpay', 'admin') NOT NULL DEFAULT 'bitpay' AFTER status;


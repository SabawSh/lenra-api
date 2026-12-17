-- The daily practice reminder (column streak_reminders) used to default to off,
-- and until now no reminder was ever sent (no scheduler ran after the move off
-- Vercel). Anyone who turned notifications on should get the daily reminder,
-- which is now the default for new settings too. They can still turn it off
-- in Settings → Notifications.
UPDATE user_notification_settings
SET streak_reminders = 1
WHERE push_enabled = 1 AND streak_reminders = 0;

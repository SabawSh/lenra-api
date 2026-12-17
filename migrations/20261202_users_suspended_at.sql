-- Admin can suspend an account. A suspended user is treated as signed out by
-- lenra-api (getCurrentUser returns null), effective on the next request.
-- The API checks for the column first, so it is safe to deploy before this runs
-- (suspending simply fails with a clear error until then).

ALTER TABLE users
  ADD COLUMN suspended_at DATETIME(3) NULL AFTER last_active;

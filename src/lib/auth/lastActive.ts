/** Minimum gap between two `users.last_active` writes for the same user. */
export const LAST_ACTIVE_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * True when a request should bump `last_active`: never recorded, older than
 * the interval, or (clock skew) stored in the future.
 */
export function shouldTouchLastActive(
  lastActive: Date | string | null | undefined,
  now: Date = new Date(),
  intervalMs: number = LAST_ACTIVE_TOUCH_INTERVAL_MS,
): boolean {
  if (lastActive == null) return true;
  const last = lastActive instanceof Date ? lastActive : new Date(lastActive);
  const lastMs = last.getTime();
  if (!Number.isFinite(lastMs)) return true;
  const age = now.getTime() - lastMs;
  return age >= intervalMs || age < 0;
}

/** A suspended user is treated as signed out everywhere. */
export function isUserSuspended(user: {
  suspendedAt?: Date | string | null;
}): boolean {
  return user.suspendedAt != null;
}

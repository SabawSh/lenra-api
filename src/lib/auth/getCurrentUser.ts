/**
 * Returns the currently signed-in user, or `null` if the visitor is anonymous
 * or the session cookie is invalid/expired.
 */
import { withMysqlConnectionRetry } from "@/lib/db/withMysqlConnectionRetry";
import { getUserById, touchUserLastActive } from "@/lib/db/queries/users";
import { maybeRewardReferral } from "@/lib/db/queries/referrals";
import type { User } from "@/lib/db/queries/users";
import type { UserId } from "@/types/schema";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import { getApiRequest } from "./apiRequestContext";
import { readSessionFromRequest } from "./readSessionFromRequest";
import { readSessionFromCookies } from "./sessionCookie";
import { isUserSuspended, shouldTouchLastActive } from "./lastActive";

const getUserByIdCached = unstable_cache(
  async (userId: UserId): Promise<User | null> =>
    withMysqlConnectionRetry(() => getUserById(userId)),
  ["user-by-id"],
  { revalidate: 300, tags: ["user"] },
);

async function loadUserForSession(userId: UserId): Promise<User | null> {
  const apiRequest = getApiRequest();
  if (apiRequest) {
    return withMysqlConnectionRetry(() => getUserById(userId));
  }
  return getUserByIdCached(userId);
}

/** Fire-and-forget, throttled `last_active` bump; never blocks or throws. */
function recordActivity(user: User): void {
  const now = new Date();
  if (!shouldTouchLastActive(user.lastActive, now)) return;
  user.lastActive = now;
  void touchUserLastActive(user.id, now).catch((error: unknown) => {
    console.warn("[getCurrentUser] last_active update failed", {
      userId: user.id,
      message: error instanceof Error ? error.message : String(error),
    });
  });
  // Invite a friend: reward once this (invited) learner qualifies. Uses the
  // same 5-minute throttle; returns at once for users without a referral.
  void maybeRewardReferral(user.id);
}

async function resolveCurrentUser(): Promise<User | null> {
  const apiRequest = getApiRequest();
  const session = apiRequest
    ? await readSessionFromRequest(apiRequest)
    : await readSessionFromCookies();
  if (!session) return null;

  const user = await loadUserForSession(session.userId);
  if (!user) return null;
  // Suspended accounts behave as signed out. The row is re-read on every
  // API request, so this takes effect immediately despite the stateless JWT.
  if (isUserSuspended(user)) return null;

  recordActivity(user);
  return user;
}

/** Used by lenra-api (no React request cache). */
export async function getCurrentUserUncached(): Promise<User | null> {
  return resolveCurrentUser();
}

export const getCurrentUser = cache(async () => resolveCurrentUser());

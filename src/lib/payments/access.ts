import { isSiteMediaAdmin } from "@/lib/auth/siteAdmin";
import {
  getActiveSubscription,
  getActiveSubscriptionExpiresAt,
} from "@/lib/db/queries/subscriptions";
import { listPractisedPartIds } from "@/lib/db/queries/userPartProgress";
import type { User } from "@/lib/db/queries/users";
import { cache } from "react";
import {
  freeClipLimit,
  freeClipUsage,
  getTrialEndsAt,
  hasFreeClipsLeft,
  isWithinFreeTrial,
  type FreeClipUsage,
} from "./trialRules";

export {
  freeClipLimit,
  getTrialEndsAt,
  hasFreeClipsLeft,
  isWithinFreeTrial,
  trialDays,
  trialSignupCutoff,
  type FreeClipUsage,
} from "./trialRules";

const getCachedActiveSubscriptionExpiresAt = cache(getActiveSubscriptionExpiresAt);
const getCachedActiveSubscription = cache(getActiveSubscription);

const loadFreeClipUsage = cache(async (userId: string): Promise<FreeClipUsage> => {
  const limit = freeClipLimit();
  return freeClipUsage(limit, await listPractisedPartIds(userId, limit));
});

/** Plan, timed trial or admin: learning is open and clips are not counted. */
async function hasUnmeteredAccess(user: User): Promise<boolean> {
  if (isSiteMediaAdmin(user)) return true;
  if (isWithinFreeTrial(user.createdAt)) return true;
  const expiresAt = await getCachedActiveSubscriptionExpiresAt(user.id);
  return expiresAt !== null && new Date(expiresAt).getTime() > Date.now();
}

export type MembershipTier = "premium" | "trial" | "free";

export type Membership = {
  tier: MembershipTier;
  planKey: string | null;
  expiresAt: string | null;
  trialEndsAt: string;
  memberSince: string;
  /** Free-clip allowance; null with a plan, a timed trial or for admins. */
  freeClips: FreeClipUsage | null;
};

export async function getUserMembership(user: User): Promise<Membership> {
  const subscription = await getCachedActiveSubscription(user.id);
  const tier: MembershipTier = subscription
    ? "premium"
    : isWithinFreeTrial(user.createdAt)
      ? "trial"
      : "free";
  const freeClips =
    tier === "free" && !isSiteMediaAdmin(user)
      ? await loadFreeClipUsage(user.id)
      : null;
  return {
    tier,
    planKey: subscription?.planKey ?? null,
    expiresAt: subscription?.expiresAt.toISOString() ?? null,
    trialEndsAt: getTrialEndsAt(user.createdAt).toISOString(),
    memberSince: new Date(user.createdAt).toISOString(),
    freeClips,
  };
}

/** Plan, timed trial, admin, or free clips still left. */
export async function userCanAccessLearning(user: User): Promise<boolean> {
  if (await hasUnmeteredAccess(user)) return true;
  return hasFreeClipsLeft(await loadFreeClipUsage(user.id));
}

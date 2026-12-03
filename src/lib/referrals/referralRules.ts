/**
 * Invite-a-friend rules (pure, no I/O).
 *
 * Product decisions (2026-12-03):
 * - Each learner gets a personal invite link `lenra.ir/?ref=<code>`; the code
 *   travels in the signup attribution cookie (lib/acquisition).
 * - A referral counts once the invited friend has studied on
 *   REFERRAL_REQUIRED_STUDY_DAYS different days (stops throwaway accounts).
 * - Then both get REFERRAL_REWARD_DAYS of premium. The inviter is rewarded for
 *   at most REFERRAL_MAX_REWARDED friends; the friend is always rewarded.
 * - Reward days start after whatever access the person already has (free
 *   trial or a running plan), so they are never wasted on a trial.
 */

export const REFERRAL_REWARD_DAYS = 7;
export const REFERRAL_MAX_REWARDED = 10;
export const REFERRAL_REQUIRED_STUDY_DAYS = 2;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Lowercase (attribution lowercases `ref`), no look-alike characters. */
const CODE_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const INVITE_CODE_LENGTH = 7;
const INVITE_CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${INVITE_CODE_LENGTH}}$`);

export function generateInviteCode(
  randomInt: (maxExclusive: number) => number,
): string {
  let code = "";
  for (let i = 0; i < INVITE_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return code;
}

export function isInviteCodeFormat(value: string | null | undefined): value is string {
  return typeof value === "string" && INVITE_CODE_RE.test(value);
}

/** When the reward period starts: after the latest of now, the running plan and the free trial. */
export function referralRewardWindow(params: {
  now: Date;
  activePlanExpiresAt: Date | null;
  trialEndsAt: Date;
  days?: number;
}): { startsAt: Date; expiresAt: Date } {
  const startMs = Math.max(
    params.now.getTime(),
    params.activePlanExpiresAt?.getTime() ?? 0,
    params.trialEndsAt.getTime(),
  );
  const days = params.days ?? REFERRAL_REWARD_DAYS;
  return {
    startsAt: new Date(startMs),
    expiresAt: new Date(startMs + days * DAY_MS),
  };
}

export function inviterMayBeRewarded(alreadyRewarded: number): boolean {
  return alreadyRewarded < REFERRAL_MAX_REWARDED;
}

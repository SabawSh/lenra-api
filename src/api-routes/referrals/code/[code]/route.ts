import { NextResponse } from "next/server";
import { isValidInviteCode } from "@/lib/db/queries/referrals";
import { REFERRAL_REWARD_DAYS } from "@/lib/referrals/referralRules";

export const runtime = "nodejs";

type Ctx = { params: Promise<{ code: string }> };

/**
 * GET /api/referrals/code/{code} — public: `{ valid, rewardDays }`, whether this is a
 * learner's invite code (the sign-in page then mentions the friend reward).
 * Reveals nothing about who owns the code.
 */
export async function GET(_req: Request, { params }: Ctx) {
  const { code } = await params;
  const valid = await isValidInviteCode(code.trim().toLowerCase());
  return NextResponse.json(
    { valid, rewardDays: REFERRAL_REWARD_DAYS },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}

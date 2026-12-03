import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { getReferralSummary } from "@/lib/db/queries/referrals";

export const runtime = "nodejs";

/**
 * GET /api/referrals/me — the signed-in learner's invite code and counts.
 * `{ summary: null }` until the referrals migration runs.
 */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const summary = await getReferralSummary(user.id);
  return NextResponse.json(
    { summary },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}

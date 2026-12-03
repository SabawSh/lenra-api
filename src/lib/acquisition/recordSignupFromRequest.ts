import {
  ACQUISITION_COOKIE,
  buildSignupAttribution,
  type SignupMethod,
} from "@/lib/acquisition/signupAttribution";
import { parseCookieHeader } from "@/lib/auth/readSessionFromRequest";
import { recordReferralAtSignup } from "@/lib/db/queries/referrals";
import { recordSignupAttribution } from "@/lib/db/queries/userAcquisition";
import type { NextResponse } from "next/server";

/**
 * Call once, right after a new account is created: saves where the visitor
 * came from, links an invite-a-friend referral, and clears the `lenra_acq`
 * cookie. Never throws.
 */
export async function recordSignupFromRequest(
  req: Request,
  res: NextResponse,
  userId: string,
  method: SignupMethod,
): Promise<void> {
  let cookies: Record<string, string> = {};
  try {
    cookies = parseCookieHeader(req.headers.get("cookie") ?? "");
  } catch {
    // A malformed cookie header must not block signup.
  }
  const attribution = buildSignupAttribution({
    cookies,
    userAgent: req.headers.get("user-agent"),
    method,
  });
  await Promise.all([
    recordSignupAttribution(userId, attribution),
    // `?ref=` may be a learner's invite code (invite a friend).
    recordReferralAtSignup(userId, attribution.refCode),
  ]);
  if (cookies[ACQUISITION_COOKIE]) {
    res.cookies.set(ACQUISITION_COOKIE, "", { path: "/", maxAge: 0 });
  }
}

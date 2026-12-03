import {
  ACQUISITION_COOKIE,
  buildSignupAttribution,
  type SignupMethod,
} from "@/lib/acquisition/signupAttribution";
import { parseCookieHeader } from "@/lib/auth/readSessionFromRequest";
import { recordSignupAttribution } from "@/lib/db/queries/userAcquisition";
import type { NextResponse } from "next/server";

/**
 * Call once, right after a new account is created: saves where the visitor
 * came from and clears the `lenra_acq` cookie. Never throws.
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
  await recordSignupAttribution(
    userId,
    buildSignupAttribution({
      cookies,
      userAgent: req.headers.get("user-agent"),
      method,
    }),
  );
  if (cookies[ACQUISITION_COOKIE]) {
    res.cookies.set(ACQUISITION_COOKIE, "", { path: "/", maxAge: 0 });
  }
}

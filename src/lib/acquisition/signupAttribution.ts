/**
 * Signup attribution — pure helpers (no I/O).
 *
 * The frontend middleware (lenra `proxy.ts`, `lib/acquisition/acquisitionCookie.ts`)
 * stores where a signed-out visitor came from in the `lenra_acq` cookie. When
 * an account is created we read it once and save it in `user_acquisition`.
 * The cookie is unsigned and user-controlled, so every field is re-validated
 * here; the data is only used for marketing counts, never for access.
 */

export const ACQUISITION_COOKIE = "lenra_acq";
/** Android app sign-in handoff cookie (lenra `lib/auth/appHandoffCookie.ts`). */
export const APP_HANDOFF_COOKIE = "lenra_app_handoff";
const LENRA_ANDROID_UA_MARKER = "LenraAndroid/";

const MAX_VALUE = 100;
const MAX_PATH = 200;

export type SignupPlatform = "web" | "android_app";
export type SignupMethod = "phone" | "google";

export type SignupTouch = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  refCode: string | null;
  referrerDomain: string | null;
  landingPath: string | null;
  touchedAt: Date | null;
};

export type SignupAttribution = SignupTouch & {
  /** Grouping key for reports, e.g. `instagram`, `ref:ali`, `google`, `direct`. */
  channel: string;
  platform: SignupPlatform;
  method: SignupMethod;
};

function clean(value: unknown, max = MAX_VALUE): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .toLowerCase()
    .slice(0, max)
    .trim();
  return cleaned || null;
}

function cleanDomain(value: unknown): string | null {
  const domain = clean(value);
  if (!domain || !/^[a-z0-9.-]+$/.test(domain)) return null;
  return domain;
}

function cleanPath(value: unknown): string | null {
  const path = clean(value, MAX_PATH);
  if (!path || !path.startsWith("/")) return null;
  return path;
}

const EMPTY_TOUCH: SignupTouch = {
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  refCode: null,
  referrerDomain: null,
  landingPath: null,
  touchedAt: null,
};

/** Parse the (already URL-decoded) cookie value. Anything malformed → empty touch. */
export function parseAcquisitionCookie(raw: string | null | undefined): SignupTouch {
  if (!raw) return { ...EMPTY_TOUCH };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ...EMPTY_TOUCH };
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { ...EMPTY_TOUCH };
  }
  const o = parsed as Record<string, unknown>;
  const at = typeof o.at === "number" && Number.isFinite(o.at) ? o.at : null;
  // Reject timestamps outside a sane window (before 2024 or in the future).
  const touchedAt =
    at != null && at > 1_704_067_200 && at * 1000 <= Date.now() + 86_400_000
      ? new Date(at * 1000)
      : null;
  return {
    utmSource: clean(o.src),
    utmMedium: clean(o.med),
    utmCampaign: clean(o.cmp),
    utmContent: clean(o.cnt),
    refCode: clean(o.ref),
    referrerDomain: cleanDomain(o.rdom),
    landingPath: cleanPath(o.land),
    touchedAt,
  };
}

/** Group well-known referrer hosts so reports are not split by subdomain. */
export function channelFromReferrerDomain(domain: string): string {
  const host = domain.replace(/^www\./, "").replace(/^m\./, "");
  const rules: Array<[RegExp, string]> = [
    [/(^|\.)instagram\.com$/, "instagram"],
    [/^t\.me$|(^|\.)telegram\.(org|me)$/, "telegram"],
    [/(^|\.)youtube\.com$|^youtu\.be$/, "youtube"],
    [/(^|\.)aparat\.com$/, "aparat"],
    [/(^|\.)google\.[a-z.]+$/, "google"],
    [/(^|\.)bing\.com$/, "bing"],
    [/(^|\.)duckduckgo\.com$/, "duckduckgo"],
    [/(^|\.)(twitter\.com|x\.com)$|^t\.co$/, "x"],
    [/(^|\.)linkedin\.com$|^lnkd\.in$/, "linkedin"],
    [/(^|\.)cafebazaar\.ir$/, "cafebazaar"],
    [/(^|\.)myket\.ir$/, "myket"],
  ];
  for (const [pattern, channel] of rules) {
    if (pattern.test(host)) return channel;
  }
  return host;
}

/**
 * Report grouping key. Priority: referral code, then utm_source, then the
 * external referrer, then the Android app, else `direct`.
 */
export function deriveSignupChannel(
  touch: SignupTouch,
  platform: SignupPlatform,
): string {
  if (touch.refCode) return `ref:${touch.refCode}`;
  if (touch.utmSource) return touch.utmSource;
  if (touch.referrerDomain) return channelFromReferrerDomain(touch.referrerDomain);
  if (platform === "android_app") return "android_app";
  return "direct";
}

export function detectSignupPlatform(
  userAgent: string | null | undefined,
  cookies: Record<string, string>,
): SignupPlatform {
  if ((userAgent ?? "").includes(LENRA_ANDROID_UA_MARKER)) return "android_app";
  // Google sign-in from the app runs in a Custom Tab (normal Chrome UA) that
  // carries the app handoff cookie.
  if (cookies[APP_HANDOFF_COOKIE]) return "android_app";
  return "web";
}

export function buildSignupAttribution(params: {
  cookies: Record<string, string>;
  userAgent: string | null | undefined;
  method: SignupMethod;
}): SignupAttribution {
  const touch = parseAcquisitionCookie(params.cookies[ACQUISITION_COOKIE]);
  const platform = detectSignupPlatform(params.userAgent, params.cookies);
  return {
    ...touch,
    channel: deriveSignupChannel(touch, platform),
    platform,
    method: params.method,
  };
}

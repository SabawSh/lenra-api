/**
 * Cafe Bazaar in-app billing, server side.
 *
 * The Bazaar build of the Android app sells each plan as a consumable in-app
 * product (one SKU per plan). The app buys it through Poolakey with the
 * order id as the developer payload, then sends the purchase token here.
 * Nothing is granted until Bazaar's own server confirms the token.
 *
 * Every call to Bazaar lives in this file. It follows Bazaar's developer API
 * v2 (developers.cafebazaar.ir → In-app Billing → API): OAuth 2.0 with a
 * client made in the panel (Developer API → New Client). A one-time manual
 * authorize step yields a refresh token; the server trades it for short-lived
 * access tokens (about an hour) and sends one with each validate call.
 * BAZAAR_API_BASE_URL overrides the host for testing.
 */
import type { BitpayPlanKey } from "@/lib/payments/plans";
import { BITPAY_PLAN_KEYS } from "@/lib/payments/plans";

const DEFAULT_BASE_URL = "https://pardakht.cafebazaar.ir/devapi/v2";
const DEFAULT_PACKAGE_NAME = "ir.lenra.app";
const REQUEST_TIMEOUT_MS = 10_000;
/** Refresh this long before Bazaar's stated expiry, to absorb clock skew. */
const TOKEN_EXPIRY_MARGIN_MS = 60_000;

/** Default product ids; must match the in-app products defined in the panel. */
const DEFAULT_SKUS: Record<BitpayPlanKey, string> = {
  monthly: "lenra_monthly",
  every6Months: "lenra_6_months",
  yearly: "lenra_yearly",
};

const SKU_ENV: Record<BitpayPlanKey, string> = {
  monthly: "BAZAAR_SKU_MONTHLY",
  every6Months: "BAZAAR_SKU_EVERY6MONTHS",
  yearly: "BAZAAR_SKU_YEARLY",
};

function env(name: string): string | null {
  const value = process.env[name]?.trim();
  return value ? value : null;
}

interface BazaarCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

function credentials(): BazaarCredentials | null {
  const clientId = env("BAZAAR_CLIENT_ID");
  const clientSecret = env("BAZAAR_CLIENT_SECRET");
  const refreshToken = env("BAZAAR_REFRESH_TOKEN");
  if (!clientId || !clientSecret || !refreshToken) return null;
  return { clientId, clientSecret, refreshToken };
}

export function isBazaarConfigured(): boolean {
  return credentials() !== null;
}

function baseUrl(): string {
  return (env("BAZAAR_API_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export function getBazaarPackageName(): string {
  return env("BAZAAR_PACKAGE_NAME") ?? DEFAULT_PACKAGE_NAME;
}

export function bazaarSkuForPlan(plan: BitpayPlanKey): string {
  return env(SKU_ENV[plan]) ?? DEFAULT_SKUS[plan];
}

export function bazaarPlanForSku(sku: string): BitpayPlanKey | null {
  return BITPAY_PLAN_KEYS.find((plan) => bazaarSkuForPlan(plan) === sku) ?? null;
}

/** Bazaar's view of one in-app purchase. */
export interface BazaarPurchase {
  /** 0 = purchased, 1 = refunded / cancelled. */
  purchaseState: number;
  /** 0 = consumed, 1 = not consumed yet. */
  consumptionState: number | null;
  developerPayload: string | null;
  /** Milliseconds since epoch, when Bazaar reports it. */
  purchaseTime: number | null;
}

export type BazaarValidateResult =
  | { kind: "ok"; purchase: BazaarPurchase }
  /** Bazaar does not know this token for this package and product. */
  | { kind: "not_found" }
  /** Bazaar could not answer; the client should retry later. */
  | { kind: "unavailable"; reason: string };

function toIntOrNull(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string" && /^\s*-?\d+\s*$/.test(value)) return Number(value.trim());
  return null;
}

/** Parses Bazaar's validate response. Null when purchaseState is missing. */
export function parseBazaarPurchase(body: unknown): BazaarPurchase | null {
  if (typeof body !== "object" || body === null) return null;
  const raw = body as Record<string, unknown>;
  const purchaseState = toIntOrNull(raw.purchaseState);
  if (purchaseState === null) return null;
  return {
    purchaseState,
    consumptionState: toIntOrNull(raw.consumptionState),
    developerPayload:
      typeof raw.developerPayload === "string" ? raw.developerPayload : null,
    purchaseTime: toIntOrNull(raw.purchaseTime),
  };
}

type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

type TokenResult = { ok: true; token: string } | { ok: false; reason: string };

let cachedToken: { token: string; expiresAt: number } | null = null;
let pendingToken: Promise<TokenResult> | null = null;

/** Test hook: forget any cached access token. */
export function resetBazaarTokenCache(): void {
  cachedToken = null;
  pendingToken = null;
}

async function requestAccessToken(
  creds: BazaarCredentials,
  fetchImpl: FetchLike,
): Promise<TokenResult> {
  let res: Response;
  try {
    res = await fetchImpl(`${baseUrl()}/auth/token/`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        refresh_token: creds.refreshToken,
      }).toString(),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.name : "network_error" };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    // handled below
  }
  const raw = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  if (!res.ok || typeof raw.access_token !== "string" || !raw.access_token) {
    const error = typeof raw.error === "string" ? raw.error : `status_${res.status}`;
    return { ok: false, reason: `token_${error}` };
  }
  // Docs say seconds (3600), but the live API has answered 3600000; never
  // trust a token for more than an hour. A rejected token is refreshed anyway.
  const expiresInSec = Math.min(toIntOrNull(raw.expires_in) ?? 3600, 3600);
  cachedToken = {
    token: raw.access_token,
    expiresAt: Date.now() + Math.max(0, expiresInSec * 1000 - TOKEN_EXPIRY_MARGIN_MS),
  };
  return { ok: true, token: raw.access_token };
}

/** A valid access token, refreshed when it is about to expire. */
async function getAccessToken(
  creds: BazaarCredentials,
  fetchImpl: FetchLike,
): Promise<TokenResult> {
  if (cachedToken && cachedToken.expiresAt > Date.now()) {
    return { ok: true, token: cachedToken.token };
  }
  // One refresh at a time; concurrent verify calls share it.
  pendingToken ??= requestAccessToken(creds, fetchImpl).finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}

/** Asks Bazaar whether a purchase token is a real purchase of this product. */
export async function validateBazaarPurchase(
  params: { productId: string; purchaseToken: string },
  fetchImpl: FetchLike = fetch,
): Promise<BazaarValidateResult> {
  const creds = credentials();
  if (!creds) return { kind: "unavailable", reason: "not_configured" };

  const path =
    `${baseUrl()}/api/validate/${encodeURIComponent(getBazaarPackageName())}` +
    `/inapp/${encodeURIComponent(params.productId)}` +
    `/purchases/${encodeURIComponent(params.purchaseToken)}/`;

  let res: Response | null = null;
  // A second try only when Bazaar rejects a cached token (revoked or expired early).
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await getAccessToken(creds, fetchImpl);
    if (!token.ok) return { kind: "unavailable", reason: token.reason };
    try {
      res = await fetchImpl(`${path}?access_token=${encodeURIComponent(token.token)}`, {
        method: "GET",
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (error) {
      return {
        kind: "unavailable",
        reason: error instanceof Error ? error.name : "network_error",
      };
    }
    if (res.status !== 401 && res.status !== 403) break;
    cachedToken = null;
  }
  if (!res) return { kind: "unavailable", reason: "no_response" };

  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    if (res.ok) return { kind: "unavailable", reason: "invalid_json" };
  }

  if (!res.ok) {
    const error =
      typeof body === "object" && body !== null
        ? (body as Record<string, unknown>).error
        : undefined;
    // Bazaar: a purchase is surely not made only when error is "not_found".
    if (res.status === 404 && error === "not_found") return { kind: "not_found" };
    return {
      kind: "unavailable",
      reason: `bazaar_status_${res.status}${typeof error === "string" ? `_${error}` : ""}`,
    };
  }

  const purchase = parseBazaarPurchase(body);
  if (!purchase) return { kind: "unavailable", reason: "invalid_response" };
  return { kind: "ok", purchase };
}

export type BazaarPurchaseCheck =
  | { ok: true }
  | { ok: false; reason: "refunded" | "payload_mismatch" };

/**
 * Whether a confirmed Bazaar purchase may pay for this order. The developer
 * payload must be the order id, so a token bought for one account cannot be
 * redeemed by another.
 */
export function checkBazaarPurchaseForOrder(
  purchase: BazaarPurchase,
  orderId: string,
): BazaarPurchaseCheck {
  if (purchase.purchaseState !== 0) return { ok: false, reason: "refunded" };
  if (purchase.developerPayload !== orderId) {
    return { ok: false, reason: "payload_mismatch" };
  }
  return { ok: true };
}

/**
 * Purchase tokens are opaque; reject anything that is clearly not one
 * (empty, too long for the column, or containing spaces or control chars).
 */
export function isPlausiblePurchaseToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.length >= 4 &&
    value.length <= 255 &&
    /^[\x21-\x7e]+$/.test(value)
  );
}

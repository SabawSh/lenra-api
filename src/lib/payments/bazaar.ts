/**
 * Cafe Bazaar in-app billing, server side.
 *
 * The Bazaar build of the Android app sells each plan as a consumable in-app
 * product (one SKU per plan). The app buys it through Poolakey with the
 * order id as the developer payload, then sends the purchase token here.
 * Nothing is granted until Bazaar's own server confirms the token.
 *
 * Every call to Bazaar lives in this file. The endpoint shape and the header
 * below follow Bazaar's developer API v2; confirm them against the panel
 * (pishkhan.cafebazaar.ir → API) before going live. BAZAAR_API_BASE_URL
 * overrides the host for testing.
 */
import type { BitpayPlanKey } from "@/lib/payments/plans";
import { BITPAY_PLAN_KEYS } from "@/lib/payments/plans";

const DEFAULT_BASE_URL = "https://pardakht.cafebazaar.ir/devapi/v2";
const DEFAULT_PACKAGE_NAME = "ir.lenra.app";
const API_SECRET_HEADER = "CAFEBAZAAR-PISHKHAN-API-SECRET";
const REQUEST_TIMEOUT_MS = 10_000;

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

export function isBazaarConfigured(): boolean {
  return env("BAZAAR_API_SECRET") !== null;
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

/** Asks Bazaar whether a purchase token is a real purchase of this product. */
export async function validateBazaarPurchase(
  params: { productId: string; purchaseToken: string },
  fetchImpl: FetchLike = fetch,
): Promise<BazaarValidateResult> {
  const secret = env("BAZAAR_API_SECRET");
  if (!secret) return { kind: "unavailable", reason: "not_configured" };

  const base = (env("BAZAAR_API_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
  const url =
    `${base}/api/validate/${encodeURIComponent(getBazaarPackageName())}` +
    `/inapp/${encodeURIComponent(params.productId)}` +
    `/purchases/${encodeURIComponent(params.purchaseToken)}/`;

  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "GET",
      headers: { [API_SECRET_HEADER]: secret, accept: "application/json" },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    return {
      kind: "unavailable",
      reason: error instanceof Error ? error.name : "network_error",
    };
  }

  if (res.status === 404) return { kind: "not_found" };
  if (!res.ok) return { kind: "unavailable", reason: `bazaar_status_${res.status}` };

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    return { kind: "unavailable", reason: "invalid_json" };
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

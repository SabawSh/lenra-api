import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import {
  completeBazaarOrder,
  getBazaarOrder,
  markBazaarOrderFailed,
} from "@/lib/db/queries/paymentOrders";
import {
  bazaarSkuForPlan,
  checkBazaarPurchaseForOrder,
  isPlausiblePurchaseToken,
  validateBazaarPurchase,
} from "@/lib/payments/bazaar";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

function fail(error: string, status: number) {
  return NextResponse.json({ ok: false, error }, { status, headers: noStore });
}

/**
 * POST /api/payments/bazaar/verify  { orderId, purchaseToken }
 *
 * Activates the plan once Bazaar's server confirms the purchase token and its
 * developer payload is this order. Safe to call again with the same token:
 * the second call reports `alreadyPaid`.
 *
 * The app consumes the purchase only after `ok: true`. On 502 (Bazaar did not
 * answer) it keeps the purchase and retries later.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) return fail("unauthorized", 401);

  type VerifyBody = { orderId?: unknown; purchaseToken?: unknown };
  let body: VerifyBody | null = null;
  try {
    body = (await req.json()) as VerifyBody;
  } catch {
    return fail("invalid_json", 400);
  }

  const orderId = typeof body?.orderId === "string" ? body.orderId.trim() : "";
  const purchaseToken = body?.purchaseToken;
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) return fail("invalid_order", 400);
  if (!isPlausiblePurchaseToken(purchaseToken)) return fail("invalid_token", 400);

  try {
    const info = await getBazaarOrder(orderId);
    if (!info || info.order.userId !== user.id) return fail("invalid_order", 404);

    const productId = info.productId ?? bazaarSkuForPlan(info.order.planKey);
    const validation = await validateBazaarPurchase({ productId, purchaseToken });
    if (validation.kind === "unavailable") {
      console.warn("[bazaar] validate unavailable", { orderId, reason: validation.reason });
      return fail("bazaar_unavailable", 502);
    }
    if (validation.kind === "not_found") {
      return fail("purchase_not_found", 400);
    }

    const check = checkBazaarPurchaseForOrder(validation.purchase, orderId);
    if (!check.ok) {
      console.warn("[bazaar] purchase rejected", { orderId, reason: check.reason });
      if (check.reason === "refunded") {
        await markBazaarOrderFailed(orderId).catch(() => {});
      }
      return fail(check.reason, 400);
    }

    const done = await completeBazaarOrder({ orderId, purchaseToken });
    if (!done.ok) {
      console.warn("[bazaar] could not complete order", { orderId, reason: done.reason });
      return fail(done.reason, 409);
    }
    return NextResponse.json(
      {
        ok: true,
        alreadyPaid: done.alreadyPaid,
        plan: info.order.planKey,
        expiresAt: done.expiresAt.toISOString(),
      },
      { headers: noStore },
    );
  } catch (error) {
    console.error("[bazaar] verify failed", error);
    return fail("verify_error", 500);
  }
}

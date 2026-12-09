import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import { createPendingBazaarOrder } from "@/lib/db/queries/paymentOrders";
import { bazaarSkuForPlan, isBazaarConfigured } from "@/lib/payments/bazaar";
import { getPlanAmountRial, isBitpayPlanKey } from "@/lib/payments/plans";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const noStore = { "Cache-Control": "no-store" };

/**
 * POST /api/payments/bazaar/start  { plan }
 *
 * Creates a pending order for the Bazaar build of the Android app. The app
 * buys `productId` through Poolakey with `payload` as the developer payload,
 * then calls /api/payments/bazaar/verify. Discount codes do not apply here:
 * Bazaar charges the price set for the product in its panel.
 */
export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401, headers: noStore });
  }

  let body: { plan?: unknown } | null = null;
  try {
    body = (await req.json()) as { plan?: unknown };
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400, headers: noStore });
  }

  const plan = typeof body?.plan === "string" ? body.plan : "";
  if (!isBitpayPlanKey(plan)) {
    return NextResponse.json({ ok: false, error: "invalid_plan" }, { status: 400, headers: noStore });
  }

  if (!isBazaarConfigured()) {
    return NextResponse.json(
      { ok: false, error: "bazaar_not_configured" },
      { status: 503, headers: noStore },
    );
  }

  const productId = bazaarSkuForPlan(plan);
  try {
    const order = await createPendingBazaarOrder({
      userId: user.id,
      planKey: plan,
      productId,
      amountRial: getPlanAmountRial(plan),
    });
    return NextResponse.json(
      { ok: true, orderId: order.id, productId, payload: order.id },
      { headers: noStore },
    );
  } catch (error) {
    console.error("[bazaar] could not create order", error);
    return NextResponse.json({ ok: false, error: "order_failed" }, { status: 500, headers: noStore });
  }
}

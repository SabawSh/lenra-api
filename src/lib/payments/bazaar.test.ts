import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  bazaarPlanForSku,
  bazaarSkuForPlan,
  checkBazaarPurchaseForOrder,
  isPlausiblePurchaseToken,
  parseBazaarPurchase,
  validateBazaarPurchase,
  type BazaarPurchase,
} from "./bazaar.js";

const ORDER = "0b7e1c1e-6f3a-4b8e-9d55-2f1a8c7d9e10";
const saved = { ...process.env };

afterEach(() => {
  process.env = { ...saved };
});

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("SKUs", () => {
  it("defaults map both ways", () => {
    assert.equal(bazaarSkuForPlan("monthly"), "lenra_monthly");
    assert.equal(bazaarPlanForSku("lenra_yearly"), "yearly");
    assert.equal(bazaarPlanForSku("unknown"), null);
  });
  it("env overrides a SKU", () => {
    process.env.BAZAAR_SKU_EVERY6MONTHS = "six";
    assert.equal(bazaarSkuForPlan("every6Months"), "six");
    assert.equal(bazaarPlanForSku("six"), "every6Months");
  });
});

describe("parseBazaarPurchase", () => {
  it("reads numbers sent as strings", () => {
    assert.deepEqual(
      parseBazaarPurchase({
        purchaseState: "0",
        consumptionState: 1,
        developerPayload: ORDER,
        purchaseTime: 1765000000000,
        kind: "androidpublisher#inappPurchase",
      }),
      {
        purchaseState: 0,
        consumptionState: 1,
        developerPayload: ORDER,
        purchaseTime: 1765000000000,
      },
    );
  });
  it("rejects a body without purchaseState", () => {
    assert.equal(parseBazaarPurchase({ error: "x" }), null);
    assert.equal(parseBazaarPurchase(null), null);
  });
});

describe("checkBazaarPurchaseForOrder", () => {
  const good: BazaarPurchase = {
    purchaseState: 0,
    consumptionState: 1,
    developerPayload: ORDER,
    purchaseTime: null,
  };
  it("accepts a purchase made for this order", () => {
    assert.deepEqual(checkBazaarPurchaseForOrder(good, ORDER), { ok: true });
  });
  it("rejects a refunded purchase", () => {
    assert.deepEqual(checkBazaarPurchaseForOrder({ ...good, purchaseState: 1 }, ORDER), {
      ok: false,
      reason: "refunded",
    });
  });
  it("rejects a token bought for another order", () => {
    assert.deepEqual(
      checkBazaarPurchaseForOrder({ ...good, developerPayload: "other" }, ORDER),
      { ok: false, reason: "payload_mismatch" },
    );
    assert.deepEqual(
      checkBazaarPurchaseForOrder({ ...good, developerPayload: null }, ORDER),
      { ok: false, reason: "payload_mismatch" },
    );
  });
});

describe("isPlausiblePurchaseToken", () => {
  it("accepts opaque tokens and rejects junk", () => {
    assert.equal(isPlausiblePurchaseToken("AbC123_-.xyz"), true);
    assert.equal(isPlausiblePurchaseToken("has space"), false);
    assert.equal(isPlausiblePurchaseToken(""), false);
    assert.equal(isPlausiblePurchaseToken("x".repeat(256)), false);
    assert.equal(isPlausiblePurchaseToken(42), false);
  });
});

describe("validateBazaarPurchase", () => {
  it("is unavailable without a secret, and never calls Bazaar", async () => {
    delete process.env.BAZAAR_API_SECRET;
    let called = false;
    const result = await validateBazaarPurchase(
      { productId: "lenra_monthly", purchaseToken: "tok123" },
      async () => {
        called = true;
        return jsonResponse(200, {});
      },
    );
    assert.deepEqual(result, { kind: "unavailable", reason: "not_configured" });
    assert.equal(called, false);
  });

  it("sends the secret header and an encoded URL", async () => {
    process.env.BAZAAR_API_SECRET = "s3cret";
    process.env.BAZAAR_API_BASE_URL = "https://bazaar.test/devapi/v2/";
    let seenUrl = "";
    let seenHeaders: Record<string, string> = {};
    const result = await validateBazaarPurchase(
      { productId: "lenra_monthly", purchaseToken: "a/b" },
      async (url, init) => {
        seenUrl = url;
        seenHeaders = init.headers as Record<string, string>;
        return jsonResponse(200, { purchaseState: 0, consumptionState: 1, developerPayload: ORDER });
      },
    );
    assert.equal(
      seenUrl,
      "https://bazaar.test/devapi/v2/api/validate/ir.lenra.app/inapp/lenra_monthly/purchases/a%2Fb/",
    );
    assert.equal(seenHeaders["CAFEBAZAAR-PISHKHAN-API-SECRET"], "s3cret");
    assert.equal(result.kind, "ok");
  });

  it("maps 404 to not_found and other failures to unavailable", async () => {
    process.env.BAZAAR_API_SECRET = "s3cret";
    const call = (fetchImpl: (u: string, i: RequestInit) => Promise<Response>) =>
      validateBazaarPurchase({ productId: "p", purchaseToken: "tok123" }, fetchImpl);

    assert.deepEqual(await call(async () => jsonResponse(404, {})), { kind: "not_found" });
    assert.deepEqual(await call(async () => jsonResponse(500, {})), {
      kind: "unavailable",
      reason: "bazaar_status_500",
    });
    assert.deepEqual(await call(async () => new Response("<html>", { status: 200 })), {
      kind: "unavailable",
      reason: "invalid_json",
    });
    assert.deepEqual(await call(async () => jsonResponse(200, { foo: 1 })), {
      kind: "unavailable",
      reason: "invalid_response",
    });
    const thrown = await call(async () => {
      throw new TypeError("fetch failed");
    });
    assert.equal(thrown.kind, "unavailable");
  });
});

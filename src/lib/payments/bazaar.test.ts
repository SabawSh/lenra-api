import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  bazaarPlanForSku,
  bazaarSkuForPlan,
  checkBazaarPurchaseForOrder,
  isPlausiblePurchaseToken,
  parseBazaarPurchase,
  resetBazaarTokenCache,
  validateBazaarPurchase,
  type BazaarPurchase,
} from "./bazaar.js";

const ORDER = "0b7e1c1e-6f3a-4b8e-9d55-2f1a8c7d9e10";
const saved = { ...process.env };

afterEach(() => {
  process.env = { ...saved };
  resetBazaarTokenCache();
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

function configure() {
  process.env.BAZAAR_CLIENT_ID = "cid";
  process.env.BAZAAR_CLIENT_SECRET = "csecret";
  process.env.BAZAAR_REFRESH_TOKEN = "rtok";
  process.env.BAZAAR_API_BASE_URL = "https://bazaar.test/devapi/v2/";
}

const TOKEN_URL = "https://bazaar.test/devapi/v2/auth/token/";

/** Fake Bazaar: answers the token endpoint, hands validate calls to `onValidate`. */
function fakeBazaar(onValidate: (url: string) => Response, tokens = ["at1", "at2", "at3"]) {
  const calls: { url: string; body?: string }[] = [];
  let next = 0;
  const fetchImpl = async (url: string, init: RequestInit) => {
    calls.push({ url, body: typeof init.body === "string" ? init.body : undefined });
    if (url === TOKEN_URL) {
      return jsonResponse(200, { access_token: tokens[next++], token_type: "Bearer", expires_in: 3600 });
    }
    return onValidate(url);
  };
  return { calls, fetchImpl };
}

describe("validateBazaarPurchase", () => {
  it("is unavailable without OAuth credentials, and never calls Bazaar", async () => {
    delete process.env.BAZAAR_CLIENT_ID;
    delete process.env.BAZAAR_CLIENT_SECRET;
    delete process.env.BAZAAR_REFRESH_TOKEN;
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

  it("trades the refresh token for an access token and sends it with an encoded URL", async () => {
    configure();
    const { calls, fetchImpl } = fakeBazaar(() =>
      jsonResponse(200, { purchaseState: 0, consumptionState: 1, developerPayload: ORDER }),
    );
    const result = await validateBazaarPurchase(
      { productId: "lenra_monthly", purchaseToken: "a/b" },
      fetchImpl,
    );
    assert.equal(result.kind, "ok");
    assert.equal(calls[0].url, TOKEN_URL);
    const form = new URLSearchParams(calls[0].body);
    assert.equal(form.get("grant_type"), "refresh_token");
    assert.equal(form.get("client_id"), "cid");
    assert.equal(form.get("client_secret"), "csecret");
    assert.equal(form.get("refresh_token"), "rtok");
    assert.equal(
      calls[1].url,
      "https://bazaar.test/devapi/v2/api/validate/ir.lenra.app/inapp/lenra_monthly/purchases/a%2Fb/?access_token=at1",
    );
  });

  it("reuses the access token until it expires", async () => {
    configure();
    const { calls, fetchImpl } = fakeBazaar(() => jsonResponse(200, { purchaseState: 0 }));
    await validateBazaarPurchase({ productId: "p", purchaseToken: "tok1" }, fetchImpl);
    await validateBazaarPurchase({ productId: "p", purchaseToken: "tok2" }, fetchImpl);
    assert.equal(calls.filter((c) => c.url === TOKEN_URL).length, 1);
  });

  it("refreshes once when Bazaar rejects the token", async () => {
    configure();
    let n = 0;
    const { calls, fetchImpl } = fakeBazaar((url) =>
      n++ === 0 ? jsonResponse(401, { error: "invalid_token" }) : jsonResponse(200, { purchaseState: 0 }),
    );
    const result = await validateBazaarPurchase({ productId: "p", purchaseToken: "tok123" }, fetchImpl);
    assert.equal(result.kind, "ok");
    assert.equal(calls.filter((c) => c.url === TOKEN_URL).length, 2);
    assert.ok(calls[calls.length - 1].url.endsWith("access_token=at2"));
  });

  it("is unavailable when the refresh token is refused", async () => {
    configure();
    const result = await validateBazaarPurchase({ productId: "p", purchaseToken: "tok123" }, async () =>
      jsonResponse(400, { error: "invalid_grant" }),
    );
    assert.deepEqual(result, { kind: "unavailable", reason: "token_invalid_grant" });
  });

  it("only a 404 with error not_found means the purchase does not exist", async () => {
    configure();
    const call = (onValidate: (url: string) => Response) =>
      validateBazaarPurchase({ productId: "p", purchaseToken: "tok123" }, fakeBazaar(onValidate).fetchImpl);

    assert.deepEqual(await call(() => jsonResponse(404, { error: "not_found" })), { kind: "not_found" });
    resetBazaarTokenCache();
    assert.deepEqual(await call(() => jsonResponse(404, { error: "invalid_package" })), {
      kind: "unavailable",
      reason: "bazaar_status_404_invalid_package",
    });
    resetBazaarTokenCache();
    assert.deepEqual(await call(() => jsonResponse(500, {})), {
      kind: "unavailable",
      reason: "bazaar_status_500",
    });
    resetBazaarTokenCache();
    assert.deepEqual(await call(() => new Response("<html>", { status: 200 })), {
      kind: "unavailable",
      reason: "invalid_json",
    });
    resetBazaarTokenCache();
    assert.deepEqual(await call(() => jsonResponse(200, { foo: 1 })), {
      kind: "unavailable",
      reason: "invalid_response",
    });
    resetBazaarTokenCache();
    const thrown = await call(() => {
      throw new TypeError("fetch failed");
    });
    assert.equal(thrown.kind, "unavailable");
  });
});

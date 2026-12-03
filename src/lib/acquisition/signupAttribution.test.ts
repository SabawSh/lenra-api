import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildSignupAttribution,
  channelFromReferrerDomain,
  deriveSignupChannel,
  detectSignupPlatform,
  parseAcquisitionCookie,
} from "./signupAttribution";

const cookie = (o: Record<string, unknown>) => JSON.stringify(o);

test("parses a campaign touch", () => {
  const touch = parseAcquisitionCookie(
    cookie({ src: "Instagram", med: "reel", cmp: "friends-01", cnt: "v2", land: "/", at: 1_764_000_000 }),
  );
  assert.equal(touch.utmSource, "instagram");
  assert.equal(touch.utmMedium, "reel");
  assert.equal(touch.utmCampaign, "friends-01");
  assert.equal(touch.utmContent, "v2");
  assert.equal(touch.landingPath, "/");
  assert.equal(touch.touchedAt?.toISOString(), "2025-11-24T16:00:00.000Z");
});

test("malformed or hostile cookies give an empty touch", () => {
  for (const raw of [undefined, "", "not json", "[]", "null", "42"]) {
    const touch = parseAcquisitionCookie(raw);
    assert.equal(touch.utmSource, null);
    assert.equal(touch.touchedAt, null);
  }
  const touch = parseAcquisitionCookie(
    cookie({ src: 5, rdom: "evil.com/<script>", land: "javascript:x", at: 9e15, ref: "x".repeat(500) }),
  );
  assert.equal(touch.utmSource, null);
  assert.equal(touch.referrerDomain, null);
  assert.equal(touch.landingPath, null);
  assert.equal(touch.touchedAt, null);
  assert.equal(touch.refCode?.length, 100);
});

test("channel priority: ref, utm_source, referrer, app, direct", () => {
  const base = parseAcquisitionCookie(undefined);
  assert.equal(
    deriveSignupChannel({ ...base, refCode: "ali", utmSource: "instagram" }, "web"),
    "ref:ali",
  );
  assert.equal(
    deriveSignupChannel({ ...base, utmSource: "telegram", referrerDomain: "google.com" }, "web"),
    "telegram",
  );
  assert.equal(deriveSignupChannel({ ...base, referrerDomain: "www.google.com" }, "web"), "google");
  assert.equal(deriveSignupChannel(base, "android_app"), "android_app");
  assert.equal(deriveSignupChannel(base, "web"), "direct");
});

test("groups well-known referrer hosts", () => {
  assert.equal(channelFromReferrerDomain("l.instagram.com"), "instagram");
  assert.equal(channelFromReferrerDomain("t.me"), "telegram");
  assert.equal(channelFromReferrerDomain("web.telegram.org"), "telegram");
  assert.equal(channelFromReferrerDomain("m.youtube.com"), "youtube");
  assert.equal(channelFromReferrerDomain("youtu.be"), "youtube");
  assert.equal(channelFromReferrerDomain("www.google.co.uk"), "google");
  assert.equal(channelFromReferrerDomain("www.aparat.com"), "aparat");
  assert.equal(channelFromReferrerDomain("cafebazaar.ir"), "cafebazaar");
  assert.equal(channelFromReferrerDomain("www.example.com"), "example.com");
});

test("detects the Android app", () => {
  assert.equal(detectSignupPlatform("Mozilla/5.0 LenraAndroid/1.4.0", {}), "android_app");
  assert.equal(detectSignupPlatform("Mozilla/5.0 Chrome", { lenra_app_handoff: "x" }), "android_app");
  assert.equal(detectSignupPlatform("Mozilla/5.0 Chrome", {}), "web");
  assert.equal(detectSignupPlatform(null, {}), "web");
});

test("builds the full attribution from request cookies", () => {
  const attribution = buildSignupAttribution({
    cookies: { lenra_acq: cookie({ ref: "ali", at: 1_764_000_000, land: "/" }) },
    userAgent: "Mozilla/5.0",
    method: "phone",
  });
  assert.equal(attribution.channel, "ref:ali");
  assert.equal(attribution.platform, "web");
  assert.equal(attribution.method, "phone");
});

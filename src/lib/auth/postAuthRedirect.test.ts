import assert from "node:assert/strict";
import { test } from "node:test";
import { CURRENT_LEGAL_VERSION } from "@/lib/legal/legalVersion";
import { postAuthRedirectPath } from "./postAuthRedirect";

type U = Parameters<typeof postAuthRedirectPath>[0];

const legal: Partial<U> = {
  termsAcceptedAt: new Date(),
  privacyAcceptedAt: new Date(),
  legalVersion: CURRENT_LEGAL_VERSION,
};
const user = (over: Partial<U>): U =>
  ({
    onboardingCompletedAt: null,
    email: null,
    phone: "+989120000000",
    isSiteAdmin: false,
    ...legal,
    ...over,
  }) as U;

test("new users go to onboarding and keep the requested page", () => {
  assert.equal(
    postAuthRedirectPath(user({}), "/learn/series/v/s/e?order=3"),
    "/onboarding?next=%2Flearn%2Fseries%2Fv%2Fs%2Fe%3Forder%3D3",
  );
  assert.equal(postAuthRedirectPath(user({}), undefined), "/onboarding");
  assert.equal(postAuthRedirectPath(user({}), "/dashboard"), "/onboarding");
});

test("unsafe next paths are dropped", () => {
  assert.equal(postAuthRedirectPath(user({}), "//evil.com"), "/onboarding");
  assert.equal(postAuthRedirectPath(user({}), "/\\evil.com"), "/onboarding");
  assert.equal(postAuthRedirectPath(user({}), "https://evil.com"), "/onboarding");
});

test("onboarded users go straight to the requested page", () => {
  assert.equal(
    postAuthRedirectPath(user({ onboardingCompletedAt: new Date() }), "/learn/movie/v?order=2"),
    "/learn/movie/v?order=2",
  );
});

test("legal acceptance comes first and still keeps the page", () => {
  assert.equal(
    postAuthRedirectPath(user({ legalVersion: null }), "/learn/movie/v?order=2"),
    "/legal/accept?next=%2Fonboarding%3Fnext%3D%252Flearn%252Fmovie%252Fv%253Forder%253D2",
  );
});

test("an onboarding next (from legal acceptance) is not wrapped again", () => {
  const onboardingNext = "/onboarding?next=%2Flearn%2Fmovie%2Fv%3Forder%3D2";
  assert.equal(postAuthRedirectPath(user({}), onboardingNext), onboardingNext);
  assert.equal(postAuthRedirectPath(user({}), "/onboarding"), "/onboarding");
});

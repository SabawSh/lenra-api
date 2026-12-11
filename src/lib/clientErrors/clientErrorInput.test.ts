import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  clientErrorFingerprint,
  normalizeErrorMessage,
  parseClientErrorInput,
  topStackFrame,
} from "./clientErrorInput.js";
import {
  resetClientErrorRateLimit,
  takeClientErrorToken,
} from "./rateLimit.js";

describe("parseClientErrorInput", () => {
  it("accepts a minimal report and defaults the platform", () => {
    const r = parseClientErrorInput({ kind: "js", message: "boom" });
    assert.ok(r);
    assert.equal(r.platform, "web");
    assert.equal(r.fingerprint.length, 40);
  });

  it("refuses unknown kinds and empty messages", () => {
    assert.equal(parseClientErrorInput({ kind: "nope", message: "x" }), null);
    assert.equal(parseClientErrorInput({ kind: "js", message: "  " }), null);
    assert.equal(parseClientErrorInput(null), null);
    assert.equal(parseClientErrorInput([]), null);
  });

  it("drops query and hash from the page URL and refuses other schemes", () => {
    const r = parseClientErrorInput({
      kind: "js",
      message: "x",
      pageUrl: "https://lenra.ir/learn/movie/1?token=secret#a",
    });
    assert.equal(r?.pageUrl, "https://lenra.ir/learn/movie/1");
    assert.equal(
      parseClientErrorInput({ kind: "js", message: "x", pageUrl: "javascript:alert(1)" })?.pageUrl,
      null,
    );
  });

  it("keeps only small, flat context values", () => {
    const r = parseClientErrorInput({
      kind: "video",
      message: "x",
      context: { partId: "p1", code: 3, fatal: true, nested: { a: 1 }, "bad key": "x" },
    });
    assert.deepEqual(r?.context, { partId: "p1", code: 3, fatal: true });
  });

  it("truncates long fields", () => {
    const r = parseClientErrorInput({ kind: "js", message: "m".repeat(5000), stack: "s".repeat(9000) });
    assert.equal(r?.message.length, 1000);
    assert.equal(r?.stack?.length, 4000);
  });
});

describe("fingerprint", () => {
  it("groups messages that only differ in numbers, ids and URLs", () => {
    assert.equal(
      normalizeErrorMessage("Failed to load chunk /_next/static/chunks/e08bc26d257a1a37.js from module 601647"),
      normalizeErrorMessage("Failed to load chunk /_next/static/chunks/1ab7ba9c0d2e3f41.js from module 12"),
    );
    const a = clientErrorFingerprint({ kind: "js", name: "TypeError", message: "x is 12", stack: null });
    const b = clientErrorFingerprint({ kind: "js", name: "TypeError", message: "x is 99", stack: null });
    const c = clientErrorFingerprint({ kind: "promise", name: "TypeError", message: "x is 99", stack: null });
    assert.equal(a, b);
    assert.notEqual(a, c);
  });

  it("uses the first code frame without line numbers", () => {
    assert.equal(
      topStackFrame("TypeError: x\n    at formatNumber (https://lenra.ir/_next/static/chunks/ac4e8c54.js:1:2345)"),
      "at formatNumber (https://lenra.ir/_next/static/chunks/.js",
    );
    assert.equal(topStackFrame("formatNumber@https://lenra.ir/a.js:1:2"), "formatNumber@https://lenra.ir/a.js");
    assert.equal(topStackFrame(null), "");
  });
});

describe("rate limit", () => {
  beforeEach(() => resetClientErrorRateLimit());

  it("allows 30 reports per window per caller", () => {
    for (let i = 0; i < 30; i++) assert.equal(takeClientErrorToken("u:1", 0), true);
    assert.equal(takeClientErrorToken("u:1", 0), false);
    assert.equal(takeClientErrorToken("u:2", 0), true);
    assert.equal(takeClientErrorToken("u:1", 11 * 60 * 1000), true);
  });
});

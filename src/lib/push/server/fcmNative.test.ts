import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  buildFcmMessage,
  isDeadTokenResponse,
  isNativePushEndpoint,
  isPlausibleFcmToken,
  nativePushEndpoint,
  nativeTokenFromEndpoint,
  parseServiceAccount,
} from "./fcmNative.js";

const TOKEN = `dQw4w9WgXcQ:APA91b${"x".repeat(140)}`;

describe("native push endpoints", () => {
  it("round-trips a token through the stored endpoint", () => {
    const endpoint = nativePushEndpoint(TOKEN);
    assert.equal(isNativePushEndpoint(endpoint), true);
    assert.equal(nativeTokenFromEndpoint(endpoint), TOKEN);
  });

  it("does not mistake Web Push endpoints for app tokens", () => {
    assert.equal(isNativePushEndpoint("https://fcm.googleapis.com/fcm/send/abc"), false);
    assert.equal(isNativePushEndpoint("https://web.push.apple.com/abc"), false);
  });

  it("accepts FCM tokens and rejects junk", () => {
    assert.equal(isPlausibleFcmToken(TOKEN), true);
    assert.equal(isPlausibleFcmToken("short"), false);
    assert.equal(isPlausibleFcmToken(`${TOKEN} <script>`), false);
  });
});

describe("parseServiceAccount", () => {
  const json = JSON.stringify({
    project_id: "lenra-app",
    client_email: "push@lenra-app.iam.gserviceaccount.com",
    private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n",
  });

  it("reads raw and base64 JSON", () => {
    assert.equal(parseServiceAccount(json)?.projectId, "lenra-app");
    assert.equal(
      parseServiceAccount(Buffer.from(json).toString("base64"))?.clientEmail,
      "push@lenra-app.iam.gserviceaccount.com",
    );
  });

  it("returns null when missing or incomplete", () => {
    assert.equal(parseServiceAccount(undefined), null);
    assert.equal(parseServiceAccount(""), null);
    assert.equal(parseServiceAccount('{"project_id":"x"}'), null);
    assert.equal(parseServiceAccount("not json"), null);
  });
});

describe("buildFcmMessage", () => {
  it("puts the deep link in data and uses the reminders channel", () => {
    const m = buildFcmMessage(TOKEN, {
      title: "لنرا",
      body: "امروز هنوز تمرین نکردی.",
      deepLink: "/dashboard",
      tag: "daily",
    }).message;
    assert.equal(m.token, TOKEN);
    assert.deepEqual(m.notification, { title: "لنرا", body: "امروز هنوز تمرین نکردی." });
    assert.deepEqual(m.data, { deepLink: "/dashboard", tag: "daily" });
    assert.equal(m.android.notification.channel_id, "reminders");
    assert.equal(m.android.notification.icon, "ic_stat_lenra");
  });
});

describe("isDeadTokenResponse", () => {
  it("drops unregistered and invalid tokens only", () => {
    assert.equal(isDeadTokenResponse(404, '{"error":{"status":"NOT_FOUND"}}'), true);
    assert.equal(isDeadTokenResponse(400, '{"details":[{"errorCode":"UNREGISTERED"}]}'), true);
    assert.equal(isDeadTokenResponse(400, "The registration token is not a valid FCM registration token"), true);
    assert.equal(isDeadTokenResponse(400, "Invalid JSON payload received"), false);
    assert.equal(isDeadTokenResponse(403, "SENDER_ID_MISMATCH"), false);
    assert.equal(isDeadTokenResponse(500, ""), false);
  });
});

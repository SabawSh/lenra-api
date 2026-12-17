/**
 * Notifications to the Lenra Android app (Capacitor shell, `lenra/mobile`).
 *
 * The app's WebView cannot use Web Push, so it registers with Firebase Cloud
 * Messaging through @capacitor/push-notifications and sends its device token
 * to POST /api/push/native/subscribe. The token is kept in push_subscriptions
 * with the endpoint `fcm-native:<token>` (no p256dh/auth), so the scheduler,
 * the settings page and the test button treat the app like any other device.
 *
 * Sending uses the FCM HTTP v1 API with a Firebase service account:
 *   FCM_SERVICE_ACCOUNT_JSON = the service-account JSON file's contents,
 *   raw or base64. Without it, app devices are skipped (logged once).
 */
import { createSign } from "node:crypto";

import type { PushNotificationPayload } from "@/lib/push/types";

import { pushLog } from "./logger";
import type { PushSendResult } from "./webPush";

export const NATIVE_PUSH_ENDPOINT_PREFIX = "fcm-native:";

/** Android notification channel the app creates (lib/push/client/native.ts). */
export const NATIVE_PUSH_CHANNEL_ID = "reminders";

export function isNativePushEndpoint(endpoint: string): boolean {
  return endpoint.startsWith(NATIVE_PUSH_ENDPOINT_PREFIX);
}

export function nativePushEndpoint(token: string): string {
  return `${NATIVE_PUSH_ENDPOINT_PREFIX}${token}`;
}

export function nativeTokenFromEndpoint(endpoint: string): string {
  return endpoint.slice(NATIVE_PUSH_ENDPOINT_PREFIX.length);
}

/** FCM registration tokens are long URL-safe strings with a colon. */
export function isPlausibleFcmToken(token: string): boolean {
  return /^[A-Za-z0-9_:\-]{100,4096}$/.test(token);
}

type ServiceAccount = {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  tokenUri: string;
};

export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  const text = raw?.trim();
  if (!text) return null;
  const json = text.startsWith("{")
    ? text
    : Buffer.from(text, "base64").toString("utf8");
  try {
    const o = JSON.parse(json) as Record<string, unknown>;
    const projectId = typeof o.project_id === "string" ? o.project_id : "";
    const clientEmail = typeof o.client_email === "string" ? o.client_email : "";
    const privateKey = typeof o.private_key === "string" ? o.private_key : "";
    const tokenUri =
      typeof o.token_uri === "string" && o.token_uri
        ? o.token_uri
        : "https://oauth2.googleapis.com/token";
    if (!projectId || !clientEmail || !privateKey) return null;
    return { projectId, clientEmail, privateKey, tokenUri };
  } catch {
    return null;
  }
}

let account: ServiceAccount | null | undefined;
function getAccount(): ServiceAccount | null {
  if (account === undefined) {
    account = parseServiceAccount(process.env.FCM_SERVICE_ACCOUNT_JSON);
    if (!account) {
      pushLog.warn("FCM_SERVICE_ACCOUNT_JSON not set: app notifications are skipped");
    }
  }
  return account;
}

export function isNativePushConfigured(): boolean {
  return getAccount() !== null;
}

function base64url(input: string | Buffer): string {
  return Buffer.from(input).toString("base64url");
}

let cachedToken: { value: string; expiresAt: number } | null = null;

async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt - 60_000 > now) {
    return cachedToken.value;
  }
  const iat = Math.floor(now / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64url(
    JSON.stringify({
      iss: sa.clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: sa.tokenUri,
      iat,
      exp: iat + 3600,
    }),
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(sa.privateKey).toString("base64url");

  const res = await fetch(sa.tokenUri, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${header}.${claims}.${signature}`,
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = (await res.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };
  if (!res.ok || !body.access_token) {
    throw new Error(
      `FCM auth failed (${res.status}): ${body.error_description || body.error || "no token"}`,
    );
  }
  cachedToken = {
    value: body.access_token,
    expiresAt: now + (body.expires_in ?? 3600) * 1000,
  };
  return cachedToken.value;
}

/** The FCM v1 message for one app device. */
export function buildFcmMessage(token: string, payload: PushNotificationPayload) {
  const data: Record<string, string> = {};
  if (payload.deepLink) data.deepLink = payload.deepLink;
  if (payload.tag) data.tag = payload.tag;
  return {
    message: {
      token,
      notification: { title: payload.title, body: payload.body },
      data,
      android: {
        priority: "HIGH",
        ttl: "86400s",
        notification: {
          channel_id: NATIVE_PUSH_CHANNEL_ID,
          icon: "ic_stat_lenra",
          color: "#24D68F",
          ...(payload.tag ? { tag: payload.tag } : {}),
        },
      },
    },
  };
}

/**
 * Whether FCM's answer means the token is dead and should be dropped:
 * 404 UNREGISTERED (app uninstalled or token rotated), or 400 with an invalid
 * registration token. Other 400s are our own message mistakes: keep the token.
 */
export function isDeadTokenResponse(status: number, body: string): boolean {
  if (status === 404) return true;
  if (/UNREGISTERED/.test(body)) return true;
  return status === 400 && /registration token/i.test(body);
}

export async function sendNativePush(
  endpoint: string,
  payload: PushNotificationPayload,
): Promise<PushSendResult> {
  const sa = getAccount();
  if (!sa) {
    return { ok: false, expired: false, detail: "app notifications not configured" };
  }
  const token = nativeTokenFromEndpoint(endpoint);
  try {
    const accessToken = await getAccessToken(sa);
    const res = await fetch(
      `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(sa.projectId)}/messages:send`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(buildFcmMessage(token, payload)),
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (res.ok) {
      pushLog.info("app push sent", { token: token.slice(0, 16) });
      return { ok: true };
    }
    const body = await res.text().catch(() => "");
    const expired = isDeadTokenResponse(res.status, body);
    if (res.status === 401) cachedToken = null;
    pushLog.error("app push failed", {
      statusCode: res.status,
      token: token.slice(0, 16),
      body: body.slice(0, 200),
    });
    return {
      ok: false,
      statusCode: res.status,
      expired,
      body,
      detail: body.slice(0, 300) || undefined,
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    pushLog.error("app push failed", { token: token.slice(0, 16), message });
    return { ok: false, expired: false, detail: message.slice(0, 300) };
  }
}

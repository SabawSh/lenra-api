/**
 * Validates browser error reports (POST /api/client-errors) and groups them
 * with a fingerprint. No database access (tested in clientErrorInput.test.ts).
 */
import { createHash } from "node:crypto";

export const CLIENT_ERROR_KINDS = ["js", "promise", "render", "video", "mic"] as const;
export type ClientErrorKind = (typeof CLIENT_ERROR_KINDS)[number];

export const CLIENT_ERROR_PLATFORMS = ["web", "android", "android-bazaar"] as const;
export type ClientErrorPlatform = (typeof CLIENT_ERROR_PLATFORMS)[number];

/** Reports larger than this are refused before parsing. */
export const MAX_CLIENT_ERROR_BODY_BYTES = 16 * 1024;

const MAX_MESSAGE = 1000;
const MAX_NAME = 120;
const MAX_STACK = 4000;
const MAX_URL = 2048;
const MAX_CONTEXT_KEYS = 12;
const MAX_CONTEXT_VALUE = 200;

export type ClientErrorInput = {
  kind: ClientErrorKind;
  name: string | null;
  message: string;
  stack: string | null;
  pageUrl: string | null;
  platform: ClientErrorPlatform;
  /** Small flat map of extra facts (clip id, error code, …). */
  context: Record<string, string | number | boolean> | null;
  fingerprint: string;
};

function str(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

function cleanContext(value: unknown): ClientErrorInput["context"] {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const out: Record<string, string | number | boolean> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (Object.keys(out).length >= MAX_CONTEXT_KEYS) break;
    if (!/^[A-Za-z][A-Za-z0-9_]{0,39}$/.test(key)) continue;
    if (typeof raw === "string") out[key] = raw.slice(0, MAX_CONTEXT_VALUE);
    else if (typeof raw === "boolean") out[key] = raw;
    else if (typeof raw === "number" && Number.isFinite(raw)) out[key] = raw;
  }
  return Object.keys(out).length > 0 ? out : null;
}

/** Only http(s) page URLs, without query string or hash (they can carry tokens). */
function cleanPageUrl(value: unknown): string | null {
  const raw = str(value, MAX_URL);
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return `${url.origin}${url.pathname}`.slice(0, MAX_URL);
  } catch {
    return null;
  }
}

/** Removes the parts of a message that differ between occurrences of the same error. */
export function normalizeErrorMessage(message: string): string {
  return message
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "<id>")
    .replace(/\b[0-9a-f]{12,}\b/gi, "<hex>")
    .replace(/\d+/g, "<n>")
    .toLowerCase()
    .trim();
}

/** First stack line that points at code, without line/column numbers or chunk hashes. */
export function topStackFrame(stack: string | null): string {
  if (!stack) return "";
  for (const line of stack.split("\n")) {
    const trimmed = line.trim();
    if (!/^at\s|@/.test(trimmed)) continue;
    return trimmed
      .replace(/:\d+(:\d+)?\)?$/, "")
      .replace(/[0-9a-f]{8,}/gi, "")
      .replace(/\?.*$/, "")
      .slice(0, 200);
  }
  return "";
}

export function clientErrorFingerprint(parts: {
  kind: ClientErrorKind;
  name: string | null;
  message: string;
  stack: string | null;
}): string {
  return createHash("sha1")
    .update(
      [parts.kind, parts.name ?? "", normalizeErrorMessage(parts.message), topStackFrame(parts.stack)].join(
        "\u0000",
      ),
    )
    .digest("hex");
}

/** Returns null when the report is not usable. */
export function parseClientErrorInput(body: unknown): ClientErrorInput | null {
  if (!body || typeof body !== "object" || Array.isArray(body)) return null;
  const record = body as Record<string, unknown>;
  const kind = pick(record.kind, CLIENT_ERROR_KINDS);
  const message = str(record.message, MAX_MESSAGE);
  if (!kind || !message) return null;
  const name = str(record.name, MAX_NAME);
  const stack = str(record.stack, MAX_STACK);
  return {
    kind,
    name,
    message,
    stack,
    pageUrl: cleanPageUrl(record.pageUrl),
    platform: pick(record.platform, CLIENT_ERROR_PLATFORMS) ?? "web",
    context: cleanContext(record.context),
    fingerprint: clientErrorFingerprint({ kind, name, message, stack }),
  };
}

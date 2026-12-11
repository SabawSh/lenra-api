/**
 * Browser / app error reports from lenra.ir (replaces frontend Sentry, which
 * cannot be reached from Iran). Anonymous reports are accepted; the session
 * user is attached when present. Always answers 204 so the reporter never
 * retries or logs noise.
 */
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import {
  MAX_CLIENT_ERROR_BODY_BYTES,
  parseClientErrorInput,
} from "@/lib/clientErrors/clientErrorInput";
import {
  clientErrorRateLimitKey,
  takeClientErrorToken,
} from "@/lib/clientErrors/rateLimit";
import { isMissingTableError } from "@/lib/db/queries/adminAuditLog";
import { insertClientError } from "@/lib/db/queries/clientErrors";

export const runtime = "nodejs";

const noContent = () => new Response(null, { status: 204 });

export async function POST(req: Request) {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_CLIENT_ERROR_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return noContent();
  }
  if (text.length > MAX_CLIENT_ERROR_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const input = parseClientErrorInput(body);
  if (!input) return new Response(null, { status: 400 });

  const user = await getCurrentUser().catch(() => null);
  const userId = user?.id ?? null;
  if (!takeClientErrorToken(clientErrorRateLimitKey(req, userId))) {
    return new Response(null, { status: 429 });
  }

  const ua = req.headers.get("user-agent")?.trim().slice(0, 512) || null;
  try {
    await insertClientError({ input, userId, userAgent: ua });
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.error("[client-errors] insert failed", err);
    }
  }
  return noContent();
}

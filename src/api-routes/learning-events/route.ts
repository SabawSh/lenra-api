/**
 * Learner friction events from the learn player (microphone problems, many
 * failed tries, clips left half done, ...) for the admin "stuck learners"
 * report. Signed-in learners only. Always answers 204 on success or when the
 * events are dropped, so the reporter never retries or logs noise.
 */
import { getCurrentUser } from "@/lib/auth/getCurrentUser";
import {
  clientErrorRateLimitKey,
  takeClientErrorToken,
} from "@/lib/clientErrors/rateLimit";
import { isMissingTableError } from "@/lib/db/queries/adminAuditLog";
import { insertFrictionEvents } from "@/lib/db/queries/learningFrictionEvents";
import {
  MAX_FRICTION_BODY_BYTES,
  parseFrictionBatch,
} from "@/lib/learningFriction/frictionEventInput";

export const runtime = "nodejs";

const noContent = () => new Response(null, { status: 204 });

export async function POST(req: Request) {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_FRICTION_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return noContent();
  }
  if (text.length > MAX_FRICTION_BODY_BYTES) {
    return new Response(null, { status: 413 });
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return new Response(null, { status: 400 });
  }
  const input = parseFrictionBatch(body);
  if (!input) return new Response(null, { status: 400 });

  const user = await getCurrentUser().catch(() => null);
  if (!user) return noContent();

  // Own bucket, separate from client error reports.
  if (!takeClientErrorToken(`friction:${clientErrorRateLimitKey(req, user.id)}`)) {
    return new Response(null, { status: 429 });
  }

  try {
    await insertFrictionEvents({
      userId: user.id,
      platform: input.platform,
      events: input.events,
    });
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.error("[learning-events] insert failed", err);
    }
  }
  return noContent();
}

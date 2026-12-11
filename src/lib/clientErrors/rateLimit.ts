/**
 * In-memory limiter for POST /api/client-errors, so one broken page (or a
 * script) cannot flood the table. Per process; enough for one API instance.
 */
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 30;
const MAX_KEYS = 20_000;

const hits = new Map<string, { count: number; resetAt: number }>();

export function clientErrorRateLimitKey(req: Request, userId: string | null): string {
  if (userId) return `u:${userId}`;
  const ip =
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  return `ip:${ip}`;
}

/** Returns false when the caller is over the limit. */
export function takeClientErrorToken(key: string, now = Date.now()): boolean {
  const entry = hits.get(key);
  if (!entry || entry.resetAt <= now) {
    if (hits.size >= MAX_KEYS) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      if (hits.size >= MAX_KEYS) hits.clear();
    }
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_PER_WINDOW) return false;
  entry.count += 1;
  return true;
}

export function resetClientErrorRateLimit(): void {
  hits.clear();
}

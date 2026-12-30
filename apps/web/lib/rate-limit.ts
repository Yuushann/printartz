// Tiny in-memory limiter (one Render instance, so this is sufficient for now).
// Counters reset on deploy/restart — fine as a cost/abuse brake. If we ever run
// several instances, move this to Redis (Upstash is already provisioned).

const hits = new Map<string, number[]>();
const inflight = new Set<string>();

/** Allow at most `max` calls per `windowMs` for `key`. */
export function rateLimit(key: string, max: number, windowMs: number): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return { ok: false, retryAfterSec: Math.ceil((windowMs - (now - recent[0])) / 1000) };
  }
  recent.push(now);
  hits.set(key, recent);
  // Opportunistic cleanup so the map can't grow forever.
  if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
  return { ok: true };
}

/** One in-flight job per key (e.g. one image generation per user at a time). */
export function tryAcquire(key: string): boolean {
  if (inflight.has(key)) return false;
  inflight.add(key);
  return true;
}
export function release(key: string) {
  inflight.delete(key);
}

export const tooMany = (retryAfterSec: number, what = "requests") =>
  Response.json(
    { ok: false, error: `Too many ${what}. Please wait ${retryAfterSec > 60 ? Math.ceil(retryAfterSec / 60) + " minutes" : retryAfterSec + " seconds"} and try again.` },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );

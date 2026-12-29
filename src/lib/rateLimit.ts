type Bucket = { hits: number[] };

const buckets = new Map<string, Bucket>();

export function clientIp(_request: Request): string {
  // Visitor-controlled forwarding headers are ignored. Callers pass a key they already trust.
  return "local";
}

export function rateLimit(key: string, limit: number, windowMs: number, now = Date.now()): { ok: boolean; remaining: number; retryAfterSec: number } {
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((stamp) => now - stamp < windowMs);
  if (bucket.hits.length >= limit) {
    buckets.set(key, bucket);
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - bucket.hits[0])) / 1000));
    return { ok: false, remaining: 0, retryAfterSec };
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  return { ok: true, remaining: Math.max(0, limit - bucket.hits.length), retryAfterSec: 0 };
}

export function resetRateLimit(): void {
  buckets.clear();
}

export function limitRequest(key: string, kind: "api" | "collect"): Response | null {
  const rule = kind === "collect" ? { limit: 5, windowMs: 60_000 } : { limit: 60, windowMs: 60_000 };
  const result = rateLimit(`${kind}:${key}`, rule.limit, rule.windowMs);
  if (result.ok) return null;
  return Response.json(
    { error: "请求太频繁，请稍后再试" },
    { status: 429, headers: { "retry-after": String(result.retryAfterSec), "cache-control": "no-store" } },
  );
}

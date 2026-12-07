import { NextResponse, type NextRequest } from 'next/server';

/**
 * Best-effort fixed-window rate limiter, keyed by client IP.
 *
 * State lives in process memory, so each server instance keeps its own counts.
 * It stops casual abuse but is not a hard global quota. For production, also
 * enable Firebase App Check and set a spending budget on the Gemini API project.
 */

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = Number(process.env.RATE_LIMIT_PER_MINUTE) || 20;
const MAX_TRACKED_CLIENTS = 10_000;

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

/**
 * Cloud Run and most reverse proxies append the real client IP as the last
 * entry of X-Forwarded-For. Earlier entries can be set by the client.
 */
export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    const parts = forwarded.split(',').map((p) => p.trim()).filter(Boolean);
    const last = parts[parts.length - 1];
    if (last) return last;
  }
  return req.headers.get('x-real-ip') || 'unknown';
}

function pruneExpired(now: number) {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Returns a 429 response when the client is over the limit, otherwise null. */
export function rateLimitResponse(req: NextRequest): NextResponse | null {
  const now = Date.now();
  if (buckets.size >= MAX_TRACKED_CLIENTS) pruneExpired(now);

  const key = getClientIp(req);
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, bucket);
  }

  bucket.count += 1;
  if (bucket.count <= MAX_REQUESTS_PER_WINDOW) return null;

  const retryAfterSec = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  return NextResponse.json(
    { error: 'Too many requests. Please wait a minute and try again.' },
    { status: 429, headers: { 'Retry-After': String(retryAfterSec) } }
  );
}

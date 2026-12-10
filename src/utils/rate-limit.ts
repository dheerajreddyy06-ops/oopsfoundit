import type { NextRequest } from "next/server";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();
let lastPruneAt = Date.now();

function pruneBuckets(now: number, windowMs: number) {
  if (now - lastPruneAt < 60_000) return;
  lastPruneAt = now;
  const cutoff = now - Math.max(windowMs, 120_000);
  for (const [key, bucket] of buckets.entries()) {
    const active = bucket.timestamps.filter((ts) => ts > cutoff);
    if (active.length === 0) {
      buckets.delete(key);
    } else {
      bucket.timestamps = active;
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

/**
 * In-memory sliding-window rate limiter keyed by caller/route/IP.
 */
export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  pruneBuckets(now, windowMs);

  const cutoff = now - windowMs;
  const existing = buckets.get(key);
  const recent = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

  if (recent.length >= maxRequests) {
    const oldest = recent[0] ?? now;
    const retryAfterMs = Math.max(1000, oldest + windowMs - now);
    buckets.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - recent.length),
    retryAfterSeconds: 0,
  };
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

export async function readBoundedJson<T>(
  req: NextRequest,
  maxBytes = 65536
): Promise<
  { ok: true; data: T } | { ok: false; status: 400 | 413; error: string }
> {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Request payload exceeds ${Math.round(maxBytes / 1024)} KB limit.`,
    };
  }

  try {
    const rawText = await req.text();
    const byteLength = Buffer.byteLength(rawText, "utf8");
    if (byteLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: `Request payload exceeds ${Math.round(maxBytes / 1024)} KB limit.`,
      };
    }
    if (!rawText.trim()) {
      return { ok: false, status: 400, error: "Empty JSON request body." };
    }
    const parsed = JSON.parse(rawText) as T;
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }
}

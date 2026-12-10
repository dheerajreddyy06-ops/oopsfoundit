/**
 * @module utils/rate-limit
 * Sliding-window rate limiter, bounded prototype-safe JSON request reader,
 * and normalized proxy client-IP extractor.
 */
import type { NextRequest } from "next/server";
import { SECURITY_LIMITS } from "@/config/limits";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();
let lastPruneAt = Date.now();
const UNSAFE_JSON_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function pruneBuckets(now: number, windowMs: number) {
  if (now - lastPruneAt < SECURITY_LIMITS.rateLimitPruneIntervalMs) return;
  lastPruneAt = now;
  const cutoff =
    now - Math.max(windowMs, SECURITY_LIMITS.rateLimitPruneCutoffMinMs);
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
    const retryAfterMs = Math.max(
      SECURITY_LIMITS.minRetryAfterMs,
      oldest + windowMs - now
    );
    buckets.set(key, { timestamps: recent });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / SECURITY_LIMITS.msPerSecond),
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

/**
 * Extracts a sanitized client IP preferring trusted platform headers when present.
 */
export function getClientIp(req: NextRequest): string {
  const platformIp =
    req.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip")?.trim();
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const realIp = req.headers.get("x-real-ip")?.trim();
  const raw = platformIp || forwarded || realIp || "local";
  return raw.replace(/[\r\n\s]/g, "").slice(0, SECURITY_LIMITS.maxIpHeaderLength) || "local";
}

/**
 * Parses JSON request bodies within strict byte bounds while stripping
 * prototype-pollution keys (`__proto__`, `constructor`, `prototype`).
 */
export async function readBoundedJson<T>(
  req: NextRequest,
  maxBytes: number = SECURITY_LIMITS.defaultJsonLimitBytes
): Promise<
  { ok: true; data: T } | { ok: false; status: 400 | 413; error: string }
> {
  const maxKb = Math.round(maxBytes / SECURITY_LIMITS.bytesPerKilobyte);
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > maxBytes) {
    return {
      ok: false,
      status: 413,
      error: `Request payload exceeds ${maxKb} KB limit.`,
    };
  }

  try {
    const rawText = await req.text();
    const byteLength = Buffer.byteLength(rawText, "utf8");
    if (byteLength > maxBytes) {
      return {
        ok: false,
        status: 413,
        error: `Request payload exceeds ${maxKb} KB limit.`,
      };
    }
    if (!rawText.trim()) {
      return { ok: false, status: 400, error: "Empty JSON request body." };
    }
    const parsed = JSON.parse(rawText, (key, value) =>
      UNSAFE_JSON_KEYS.has(key) ? undefined : value
    ) as T;
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON request body." };
  }
}

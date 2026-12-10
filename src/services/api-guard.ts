/**
 * @module services/api-guard
 * Shared pre-handler pipeline for App Router API routes: enforces Same-Origin
 * CSRF protection, authentication, sliding-window rate limits, bounded JSON
 * body parsing, and structured observability logging without duplication.
 */
import { NextRequest, NextResponse } from "next/server";
import { verifyRequestCaller, type VerifiedCaller } from "@/services/auth-verify";
import {
  generateRequestId,
  validateSameOriginRequest,
} from "@/utils/api-security";
import { logApiEvent } from "@/utils/logger";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";

export interface ApiGuardOptions {
  route: string;
  ratePrefix: string;
  rateLimit: { max: number; windowMs: number };
  rateLimitMessage?: (retryAfterSeconds: number) => string;
  requireAuth?: boolean;
  maxJsonBytes?: number;
}

export type ApiGuardResult<TBody> =
  | {
      ok: true;
      requestId: string;
      startedAt: number;
      caller: VerifiedCaller | null;
      body: TBody;
    }
  | {
      ok: false;
      response: NextResponse;
    };

/**
 * Runs Origin/CSRF, optional Auth, Rate-Limit, and optional Bounded-JSON guards
 * uniformly across Next.js route handlers.
 */
export async function guardApiRoute<TBody = undefined>(
  req: NextRequest,
  options: ApiGuardOptions
): Promise<ApiGuardResult<TBody>> {
  const startedAt = Date.now();
  const requestId = generateRequestId();
  const requireAuth = options.requireAuth !== false;

  const originCheck = validateSameOriginRequest(req);
  if (!originCheck.ok) {
    logApiEvent({
      route: options.route,
      requestId,
      status: originCheck.status,
      latencyMs: Date.now() - startedAt,
      meta: { errorCode: "origin_rejected" },
    });
    return {
      ok: false,
      response: NextResponse.json(
        { error: originCheck.error },
        { status: originCheck.status, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const caller = await verifyRequestCaller(req);
  if (requireAuth && !caller) {
    logApiEvent({
      route: options.route,
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
    });
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }

  const rateKey = caller
    ? `${options.ratePrefix}:${caller.uid}:${getClientIp(req)}`
    : `${options.ratePrefix}:${getClientIp(req)}`;

  const rl = checkRateLimit(rateKey, options.rateLimit.max, options.rateLimit.windowMs);
  if (!rl.allowed) {
    logApiEvent({
      route: options.route,
      requestId,
      uid: caller?.uid,
      status: 429,
      latencyMs: Date.now() - startedAt,
    });
    const message = options.rateLimitMessage
      ? options.rateLimitMessage(rl.retryAfterSeconds)
      : `Too many requests. Wait ${rl.retryAfterSeconds}s and retry.`;
      return {
        ok: false,
        response: NextResponse.json(
          { error: message },
          {
            status: 429,
            headers: {
              "Retry-After": String(rl.retryAfterSeconds),
              "Cache-Control": "no-store",
            },
          }
        ),
      };
    }

  let body = undefined as TBody;
  if (typeof options.maxJsonBytes === "number") {
    const bodyResult = await readBoundedJson<TBody>(req, options.maxJsonBytes);
    if (!bodyResult.ok) {
      logApiEvent({
        route: options.route,
        requestId,
        uid: caller?.uid,
        status: bodyResult.status,
        latencyMs: Date.now() - startedAt,
      });
      return {
        ok: false,
        response: NextResponse.json(
          { error: bodyResult.error },
          { status: bodyResult.status, headers: { "Cache-Control": "no-store" } }
        ),
      };
    }
    body = bodyResult.data;
  }

  return {
    ok: true,
    requestId,
    startedAt,
    caller,
    body,
  };
}

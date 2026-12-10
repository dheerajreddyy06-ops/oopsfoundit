/**
 * @module app/api/sandbox/route
 * HTTP Route Handler for Local Sandbox Mode when Firebase is unconfigured.
 * Delegates persistence & authorization mutations to `services/sandbox-handlers`.
 */
import { NextRequest, NextResponse } from "next/server";
import { API_ENDPOINTS, API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import {
  isServerFirebaseConfigured,
  verifyRequestCaller,
} from "@/services/auth-verify";
import {
  handleSandboxGet,
  handleSandboxPatchAction,
  handleSandboxPostAction,
  type SandboxPatchBody,
  type SandboxPostBody,
} from "@/services/sandbox-handlers";
import { createSafeErrorBody, noStoreInit } from "@/utils/api-security";
import { checkRateLimit, getClientIp } from "@/utils/rate-limit";

function sandboxDisabledResponse() {
  return NextResponse.json(
    { error: "Local sandbox route is inactive when Firebase is configured." },
    noStoreInit(404)
  );
}

export async function GET(req: NextRequest) {
  if (isServerFirebaseConfigured()) return sandboxDisabledResponse();

  const rl = checkRateLimit(
    `sandbox-get:${getClientIp(req)}`,
    RATE_LIMITS.sandbox.max,
    RATE_LIMITS.sandbox.windowMs
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Wait ${rl.retryAfterSeconds}s and retry.` },
      noStoreInit(429, { "Retry-After": String(rl.retryAfterSeconds) })
    );
  }

  const caller = await verifyRequestCaller(req);
  const { searchParams } = new URL(req.url);
  const res = await handleSandboxGet({
    caller,
    privateForReportId: searchParams.get("privateForReportId"),
    rawLimit: searchParams.get("limit"),
    cursor: searchParams.get("cursor"),
  });
  return NextResponse.json(res.body, noStoreInit(res.status));
}

export async function POST(req: NextRequest) {
  if (isServerFirebaseConfigured()) return sandboxDisabledResponse();

  const guard = await guardApiRoute<SandboxPostBody>(req, {
    route: API_ENDPOINTS.sandbox,
    ratePrefix: "sandbox-post",
    rateLimit: RATE_LIMITS.sandbox,
    requireAuth: false,
    maxJsonBytes: API_PAYLOAD_LIMITS.sandboxJsonBytes,
  });
  if (!guard.ok) return guard.response;

  try {
    const res = await handleSandboxPostAction({
      body: guard.body,
      caller: guard.caller,
      requestId: guard.requestId,
      startedAt: guard.startedAt,
    });
    return NextResponse.json(res.body, noStoreInit(res.status));
  } catch {
    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.sandbox,
      requestId: guard.requestId,
      uid: guard.caller?.uid,
      startedAt: guard.startedAt,
      errorCode: "sandbox_post_failed",
      publicMessage: "Sandbox request failed. Please try again.",
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

export async function PATCH(req: NextRequest) {
  if (isServerFirebaseConfigured()) return sandboxDisabledResponse();

  const guard = await guardApiRoute<SandboxPatchBody>(req, {
    route: API_ENDPOINTS.sandbox,
    ratePrefix: "sandbox-patch",
    rateLimit: RATE_LIMITS.sandbox,
    requireAuth: true,
    maxJsonBytes: API_PAYLOAD_LIMITS.sandboxJsonBytes,
  });
  if (!guard.ok) return guard.response;

  try {
    const res = await handleSandboxPatchAction({
      body: guard.body,
      caller: guard.caller!,
    });
    return NextResponse.json(res.body, noStoreInit(res.status));
  } catch {
    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.sandbox,
      requestId: guard.requestId,
      uid: guard.caller?.uid,
      startedAt: guard.startedAt,
      errorCode: "sandbox_patch_failed",
      publicMessage: "Sandbox update failed. Please try again.",
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

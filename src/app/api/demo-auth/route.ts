/**
 * @module app/api/demo-auth/route
 * Verifies environment-gated Demo Workspace eligibility without returning credentials.
 */
import { NextRequest, NextResponse } from "next/server";
import { API_ENDPOINTS, API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import { isServerFirebaseConfigured } from "@/services/auth-verify";
import { noStoreInit } from "@/utils/api-security";

export async function POST(req: NextRequest) {
  if (process.env.ENABLE_DEMO_ACCOUNTS === "false") {
    return NextResponse.json(
      { error: "Demo Workspace is disabled in this environment." },
      noStoreInit(403)
    );
  }

  const guard = await guardApiRoute<{ persona?: "seeker" | "finder" }>(req, {
    route: API_ENDPOINTS.demoAuth,
    ratePrefix: "demo-auth",
    rateLimit: RATE_LIMITS.demoAuth,
    requireAuth: false,
    maxJsonBytes: API_PAYLOAD_LIMITS.defaultJsonBytes,
  });
  if (!guard.ok) return guard.response;

  const persona = guard.body.persona === "finder" ? "finder" : "seeker";
  return NextResponse.json(
    {
      enabled: true,
      mode: isServerFirebaseConfigured() ? "firebase" : "sandbox",
      persona,
    },
    noStoreInit(200)
  );
}

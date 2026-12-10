import { NextRequest, NextResponse } from "next/server";
import { API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { isServerFirebaseConfigured } from "@/services/auth-verify";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";

export async function POST(req: NextRequest) {
  const enabled = process.env.ENABLE_DEMO_ACCOUNTS !== "false";
  if (!enabled) {
    return NextResponse.json(
      { error: "Demo Workspace is disabled in this environment." },
      { status: 403 }
    );
  }

  const rl = checkRateLimit(
    `demo-auth:${getClientIp(req)}`,
    RATE_LIMITS.demoAuth.max,
    RATE_LIMITS.demoAuth.windowMs
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Wait ${rl.retryAfterSeconds}s and retry.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const bodyResult = await readBoundedJson<{ persona?: "seeker" | "finder" }>(
    req,
    API_PAYLOAD_LIMITS.defaultJsonBytes
  );
  if (!bodyResult.ok) {
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status }
    );
  }

  const persona = bodyResult.data.persona === "finder" ? "finder" : "seeker";

  return NextResponse.json({
    enabled: true,
    mode: isServerFirebaseConfigured() ? "firebase" : "sandbox",
    persona,
  });
}

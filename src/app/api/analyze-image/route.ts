import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { verifyRequestCaller } from "@/services/auth-verify";
import { analyzeItemImage } from "@/services/gemini";
import { logApiEvent } from "@/utils/logger";
import { isAllowedImageSourceUrl } from "@/utils/validation";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  const caller = await verifyRequestCaller(req);
  if (!caller) {
    logApiEvent({
      route: "/api/analyze-image",
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(
    `analyze-image:${caller.uid}:${getClientIp(req)}`,
    RATE_LIMITS.analyzeImage.max,
    RATE_LIMITS.analyzeImage.windowMs
  );
  if (!rl.allowed) {
    logApiEvent({
      route: "/api/analyze-image",
      requestId,
      uid: caller.uid,
      status: 429,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      { error: `Too many image scans. Wait ${rl.retryAfterSeconds}s and retry.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const bodyResult = await readBoundedJson<{
    imageUrl?: string;
    base64Data?: string;
    mimeType?: string;
  }>(req, API_PAYLOAD_LIMITS.analyzeImageJsonBytes);

  if (!bodyResult.ok) {
    logApiEvent({
      route: "/api/analyze-image",
      requestId,
      uid: caller.uid,
      status: bodyResult.status,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      { error: bodyResult.error },
      { status: bodyResult.status }
    );
  }

  try {
    const body = bodyResult.data;
    const imageInput =
      body.base64Data && body.mimeType
        ? `data:${body.mimeType};base64,${body.base64Data}`
        : body.imageUrl || "";

    if (!imageInput) {
      return NextResponse.json(
        { error: "Provide imageUrl or base64Data + mimeType." },
        { status: 400 }
      );
    }

    if (!isAllowedImageSourceUrl(imageInput)) {
      return NextResponse.json(
        { error: "Unsupported or untrusted image source URL." },
        { status: 400 }
      );
    }

    const result = await analyzeItemImage(imageInput, body.mimeType);
    logApiEvent({
      route: "/api/analyze-image",
      requestId,
      uid: caller.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: result.attributes.extractionMode,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Image analysis failed.";
    logApiEvent({
      route: "/api/analyze-image",
      requestId,
      uid: caller.uid,
      status: 500,
      latencyMs: Date.now() - startedAt,
      meta: { errorCode: "analyze_failed" },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

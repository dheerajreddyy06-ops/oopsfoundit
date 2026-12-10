/**
 * @module app/api/analyze-image/route
 * Authenticated Gemini Vision image extraction endpoint with strict SSRF source
 * allowlist checks and safe fallback handling.
 */
import { NextRequest, NextResponse } from "next/server";
import { API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import { analyzeItemImage } from "@/services/gemini";
import { createSafeErrorBody } from "@/utils/api-security";
import { logApiEvent } from "@/utils/logger";
import { isAllowedImageSourceUrl } from "@/utils/validation";

export async function POST(req: NextRequest) {
  const guard = await guardApiRoute<{
    imageUrl?: string;
    base64Data?: string;
    mimeType?: string;
  }>(req, {
    route: "/api/analyze-image",
    ratePrefix: "analyze-image",
    rateLimit: RATE_LIMITS.analyzeImage,
    rateLimitMessage: (s) => `Too many image scans. Wait ${s}s and retry.`,
    maxJsonBytes: API_PAYLOAD_LIMITS.analyzeImageJsonBytes,
  });
  if (!guard.ok) return guard.response;

  const { caller, body, requestId, startedAt } = guard;

  try {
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
      uid: caller!.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: result.attributes.extractionMode,
    });
    return NextResponse.json(result);
  } catch {
    const safe = createSafeErrorBody({
      route: "/api/analyze-image",
      requestId,
      uid: caller!.uid,
      startedAt,
      errorCode: "analyze_failed",
      publicMessage: "Image analysis failed. Please try again.",
    });
    return NextResponse.json(safe.body, { status: safe.status });
  }
}

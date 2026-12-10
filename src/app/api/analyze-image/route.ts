/**
 * @module app/api/analyze-image/route
 * Authenticated Gemini Vision image extraction endpoint with strict SSRF source
 * allowlist checks and safe fallback handling.
 */
import { NextRequest, NextResponse } from "next/server";
import { API_ENDPOINTS, API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import { analyzeItemImage } from "@/services/gemini";
import { createSafeErrorBody, noStoreInit } from "@/utils/api-security";
import { logApiEvent } from "@/utils/logger";
import { isAllowedImageSourceUrl } from "@/utils/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  const guard = await guardApiRoute<{
    imageUrl?: string;
    base64Data?: string;
    mimeType?: string;
  }>(req, {
    route: API_ENDPOINTS.analyzeImage,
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
        noStoreInit(400)
      );
    }

    if (!isAllowedImageSourceUrl(imageInput)) {
      return NextResponse.json(
        { error: "Unsupported or untrusted image source URL." },
        noStoreInit(400)
      );
    }

    const result = await analyzeItemImage(imageInput, body.mimeType);
    if (result.validationError) {
      logApiEvent({
        route: API_ENDPOINTS.analyzeImage,
        requestId,
        uid: caller!.uid,
        status: 400,
        latencyMs: Date.now() - startedAt,
        meta: { errorCode: result.validationError.code },
      });
      return NextResponse.json(
        {
          error: result.validationError.message,
          code: result.validationError.code,
          detectedObjects: [{ error: result.validationError }],
        },
        noStoreInit(400)
      );
    }

    logApiEvent({
      route: API_ENDPOINTS.analyzeImage,
      requestId,
      uid: caller!.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: result.attributes.extractionMode,
      meta: {
        objectCount: result.detectedObjects.length,
        ...(result.diagnosticCode ? { diagnosticCode: result.diagnosticCode } : {}),
      },
    });
    return NextResponse.json(result, noStoreInit(200));
  } catch {
    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.analyzeImage,
      requestId,
      uid: caller!.uid,
      startedAt,
      errorCode: "analyze_failed",
      publicMessage: "Image analysis failed. Please try again.",
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

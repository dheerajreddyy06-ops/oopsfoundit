/**
 * @module app/api/chat/route
 * Interactive Lost & Found Detective chatbot endpoint handling conversational intake,
 * inline base64 photo analysis, and structured match guidance without authentication barriers.
 */
import { NextRequest, NextResponse } from "next/server";
import {
  API_ENDPOINTS,
  API_PAYLOAD_LIMITS,
  FIELD_LIMITS,
  RATE_LIMITS,
} from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import {
  analyzeItemImage,
  runDetectiveChatTurn,
  type ImageAnalysisResult,
} from "@/services/gemini";
import { createSafeErrorBody, noStoreInit } from "@/utils/api-security";
import { logApiEvent } from "@/utils/logger";
import {
  sanitizeText,
  validateImageMagicBytes,
  validateImageUpload,
} from "@/utils/validation";

export const runtime = "nodejs";
export const maxDuration = 60;

interface ChatRequestBody {
  message?: string;
  history?: Array<{ role?: string; text?: string }>;
  base64Data?: string;
  mimeType?: string;
  recentCatalog?: Array<{
    id?: string;
    type?: string;
    title?: string;
    category?: string;
    locationArea?: string;
  }>;
}

const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;

function buildCompactImageSummary(analysis: ImageAnalysisResult): string {
  const parts: string[] = [];
  if (analysis.suggestedTitle) parts.push(analysis.suggestedTitle);
  if (analysis.attributes?.brandOrModel) parts.push(analysis.attributes.brandOrModel);
  if (Array.isArray(analysis.attributes?.colors) && analysis.attributes.colors.length > 0) {
    parts.push(`Colors: ${analysis.attributes.colors.join(", ")}`);
  }
  if (analysis.attributes?.summary) parts.push(analysis.attributes.summary);
  return parts.join(" — ").slice(0, FIELD_LIMITS.summary);
}

export async function POST(req: NextRequest) {
  const guard = await guardApiRoute<ChatRequestBody>(req, {
    route: API_ENDPOINTS.chat,
    ratePrefix: "chat",
    rateLimit: RATE_LIMITS.chat,
    rateLimitMessage: (s) => `Too many chat messages. Wait ${s}s and retry.`,
    requireAuth: false,
    maxJsonBytes: API_PAYLOAD_LIMITS.analyzeImageJsonBytes,
  });
  if (!guard.ok) return guard.response;

  const { caller, body, requestId, startedAt } = guard;
  const uid = caller?.uid || "guest";

  try {
    const rawMessage = sanitizeText(body.message, FIELD_LIMITS.description);
    const hasImage = typeof body.base64Data === "string" && body.base64Data.trim().length > 0;

    if (!rawMessage && !hasImage) {
      return NextResponse.json(
        { error: "Type a message or attach a photo to chat with the Detective." },
        noStoreInit(400)
      );
    }

    let imageAnalysis: ImageAnalysisResult | null = null;
    let imageSummary: string | undefined;

    if (hasImage) {
      const mimeType = typeof body.mimeType === "string" ? body.mimeType.trim() : "";
      const cleanBase64 = (body.base64Data || "").replace(/\s+/g, "");
      if (!BASE64_RE.test(cleanBase64)) {
        return NextResponse.json(
          { error: "Invalid image encoding. Please upload a valid photo." },
          noStoreInit(400)
        );
      }

      const imageBytes = Buffer.from(cleanBase64, "base64");
      const uploadCheck = validateImageUpload(mimeType, imageBytes.byteLength);
      if (!uploadCheck.valid) {
        return NextResponse.json({ error: uploadCheck.error }, noStoreInit(400));
      }

      if (!validateImageMagicBytes(new Uint8Array(imageBytes), mimeType)) {
        return NextResponse.json(
          { error: "Uploaded file content does not match its declared image format." },
          noStoreInit(400)
        );
      }

      imageAnalysis = await analyzeItemImage(
        `data:${mimeType};base64,${cleanBase64}`,
        mimeType
      );
      if (imageAnalysis.validationError) {
        return NextResponse.json(
          { error: imageAnalysis.validationError.message },
          noStoreInit(400)
        );
      }
      imageSummary = buildCompactImageSummary(imageAnalysis) || undefined;
    }

    const history = Array.isArray(body.history)
      ? body.history
          .slice(-6)
          .map((item) => ({
            role: item?.role === "assistant" ? ("assistant" as const) : ("user" as const),
            text: sanitizeText(item?.text, FIELD_LIMITS.summary),
          }))
          .filter((item) => item.text.length > 0)
      : [];

    const recentCatalog = Array.isArray(body.recentCatalog)
      ? body.recentCatalog
          .slice(0, 12)
          .map((item) => ({
            id: sanitizeText(item?.id, FIELD_LIMITS.maxUidLength),
            type: sanitizeText(item?.type, 16),
            title: sanitizeText(item?.title, FIELD_LIMITS.title),
            category: sanitizeText(item?.category, 60),
            locationArea: sanitizeText(item?.locationArea, FIELD_LIMITS.locationArea),
          }))
          .filter((item) => item.id.length > 0 && item.title.length > 0)
      : [];

    const effectiveMessage =
      rawMessage || "Identify this photo and find potential Lost & Found matches.";

    const chatResult = await runDetectiveChatTurn({
      message: effectiveMessage,
      history,
      imageSummary,
      recentCatalog,
    });

    logApiEvent({
      route: API_ENDPOINTS.chat,
      requestId,
      uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: chatResult.mode,
      meta: {
        intent: chatResult.intent,
        hasImage,
        matchCount: chatResult.matchedIds.length,
      },
    });

    return NextResponse.json(
      {
        ...chatResult,
        imageAnalysis,
      },
      noStoreInit(200)
    );
  } catch {
    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.chat,
      requestId,
      uid,
      startedAt,
      errorCode: "chat_failed",
      publicMessage: "Detective chat could not process your message. Please try again.",
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

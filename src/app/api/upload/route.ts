/**
 * @module app/api/upload/route
 * Authenticated image upload endpoint validating file size and binary magic bytes
 * before persisting through the Vercel Blob or local disk storage adapter.
 */
import { NextRequest, NextResponse } from "next/server";
import { API_ENDPOINTS, RATE_LIMITS } from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import { uploadItemImage } from "@/services/storage";
import { createSafeErrorBody, noStoreInit } from "@/utils/api-security";
import { logApiEvent } from "@/utils/logger";

export async function POST(req: NextRequest) {
  const guard = await guardApiRoute(req, {
    route: API_ENDPOINTS.upload,
    ratePrefix: "upload",
    rateLimit: RATE_LIMITS.upload,
    rateLimitMessage: (s) => `Too many uploads. Please wait ${s}s.`,
  });
  if (!guard.ok) return guard.response;

  const { caller, requestId, startedAt } = guard;

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No image file provided." },
        noStoreInit(400)
      );
    }

    const result = await uploadItemImage(file);
    logApiEvent({
      route: API_ENDPOINTS.upload,
      requestId,
      uid: caller!.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: result.storageMode,
    });
    return NextResponse.json(result, noStoreInit(200));
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : "";
    const isClientInputError =
      rawMsg.startsWith("Unsupported file format") ||
      rawMsg.startsWith("Image size must") ||
      rawMsg.startsWith("Uploaded file content");

    if (isClientInputError) {
      logApiEvent({
        route: API_ENDPOINTS.upload,
        requestId,
        uid: caller!.uid,
        status: 400,
        latencyMs: Date.now() - startedAt,
        meta: { errorCode: "invalid_image_input" },
      });
      return NextResponse.json({ error: rawMsg }, noStoreInit(400));
    }

    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.upload,
      requestId,
      uid: caller!.uid,
      startedAt,
      errorCode: "upload_failed",
      publicMessage: "Image upload failed. Please try again.",
      status: 500,
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

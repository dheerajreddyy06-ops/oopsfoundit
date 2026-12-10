import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { RATE_LIMITS } from "@/config/limits";
import { verifyRequestCaller } from "@/services/auth-verify";
import { uploadItemImage } from "@/services/storage";
import { logApiEvent } from "@/utils/logger";
import { checkRateLimit, getClientIp } from "@/utils/rate-limit";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  const caller = await verifyRequestCaller(req);
  if (!caller) {
    logApiEvent({
      route: "/api/upload",
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(
    `upload:${caller.uid}:${getClientIp(req)}`,
    RATE_LIMITS.upload.max,
    RATE_LIMITS.upload.windowMs
  );
  if (!rl.allowed) {
    logApiEvent({
      route: "/api/upload",
      requestId,
      uid: caller.uid,
      status: 429,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      { error: `Too many uploads. Please wait ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No image file provided." },
        { status: 400 }
      );
    }

    const result = await uploadItemImage(file);
    logApiEvent({
      route: "/api/upload",
      requestId,
      uid: caller.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: result.storageMode,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Image upload failed.";
    logApiEvent({
      route: "/api/upload",
      requestId,
      uid: caller.uid,
      status: 400,
      latencyMs: Date.now() - startedAt,
      meta: { errorCode: "upload_failed" },
    });
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

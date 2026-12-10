import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  API_PAYLOAD_LIMITS,
  FIELD_LIMITS,
  RATE_LIMITS,
} from "@/config/limits";
import { verifyRequestCaller } from "@/services/auth-verify";
import { generateVerificationQuestions } from "@/services/gemini";
import { sealClues } from "@/utils/crypto";
import { logApiEvent } from "@/utils/logger";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";
import { sanitizeClues, sanitizeText } from "@/utils/validation";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  const caller = await verifyRequestCaller(req);
  if (!caller) {
    logApiEvent({
      route: "/api/seal-clues",
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(
    `seal-clues:${caller.uid}:${getClientIp(req)}`,
    RATE_LIMITS.sealClues.max,
    RATE_LIMITS.sealClues.windowMs
  );
  if (!rl.allowed) {
    logApiEvent({
      route: "/api/seal-clues",
      requestId,
      uid: caller.uid,
      status: 429,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      { error: `Too many requests. Please retry in ${rl.retryAfterSeconds}s.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const bodyResult = await readBoundedJson<{
    clues?: unknown;
    itemTitle?: string;
    category?: string;
  }>(req, API_PAYLOAD_LIMITS.defaultJsonBytes);

  if (!bodyResult.ok) {
    logApiEvent({
      route: "/api/seal-clues",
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
    const clues = sanitizeClues(bodyResult.data.clues);
    if (clues.length === 0) {
      return NextResponse.json(
        { error: "At least one private verification clue is required." },
        { status: 400 }
      );
    }

    const itemTitle =
      sanitizeText(bodyResult.data.itemTitle, FIELD_LIMITS.title) || "Found Item";
    const category =
      sanitizeText(bodyResult.data.category, FIELD_LIMITS.colorItem) || "Other";

    const sealedClues = sealClues(clues);
    const { questions, mode } = await generateVerificationQuestions(
      clues,
      itemTitle,
      category
    );

    logApiEvent({
      route: "/api/seal-clues",
      requestId,
      uid: caller.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode,
      meta: { clueCount: clues.length },
    });

    return NextResponse.json({
      sealedClues,
      verificationQuestions: questions,
      questionMode: mode,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to seal verification clues.";
    logApiEvent({
      route: "/api/seal-clues",
      requestId,
      uid: caller.uid,
      status: 500,
      latencyMs: Date.now() - startedAt,
      meta: { errorCode: "seal_failed" },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * @module app/api/seal-clues/route
 * Encrypts finder private verification clues with AES-256-GCM and generates
 * non-leaking claimant questions before the found report is persisted.
 */
import { NextRequest, NextResponse } from "next/server";
import {
  API_PAYLOAD_LIMITS,
  FIELD_LIMITS,
  RATE_LIMITS,
} from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import { generateVerificationQuestions } from "@/services/gemini";
import { createSafeErrorBody } from "@/utils/api-security";
import { sealClues } from "@/utils/crypto";
import { logApiEvent } from "@/utils/logger";
import { sanitizeClues, sanitizeText } from "@/utils/validation";

export async function POST(req: NextRequest) {
  const guard = await guardApiRoute<{
    clues?: unknown;
    itemTitle?: string;
    category?: string;
  }>(req, {
    route: "/api/seal-clues",
    ratePrefix: "seal-clues",
    rateLimit: RATE_LIMITS.sealClues,
    rateLimitMessage: (s) => `Too many requests. Please retry in ${s}s.`,
    maxJsonBytes: API_PAYLOAD_LIMITS.defaultJsonBytes,
  });
  if (!guard.ok) return guard.response;

  const { caller, body, requestId, startedAt } = guard;

  try {
    const clues = sanitizeClues(body.clues);
    if (clues.length === 0) {
      return NextResponse.json(
        { error: "At least one private verification clue is required." },
        { status: 400 }
      );
    }

    const itemTitle = sanitizeText(body.itemTitle, FIELD_LIMITS.title) || "Found item";
    const category = sanitizeText(body.category, FIELD_LIMITS.colorItem) || "Other";

    const sealedClues = sealClues(clues);
    const { questions, mode } = await generateVerificationQuestions(
      clues,
      itemTitle,
      category
    );

    logApiEvent({
      route: "/api/seal-clues",
      requestId,
      uid: caller!.uid,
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
  } catch {
    const safe = createSafeErrorBody({
      route: "/api/seal-clues",
      requestId,
      uid: caller!.uid,
      startedAt,
      errorCode: "seal_failed",
      publicMessage: "Failed to seal verification clues. Please try again.",
    });
    return NextResponse.json(safe.body, { status: safe.status });
  }
}

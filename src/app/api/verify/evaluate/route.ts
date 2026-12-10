/**
 * @module app/api/verify/evaluate/route
 * Unseals encrypted finder clues server-side, evaluates claimant answers cleanly
 * as an advisory signal only, and enforces the maximum verification attempt limit.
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
  MAX_VERIFICATION_ATTEMPTS,
  fetchAuthoritativeMatch,
  fetchAuthoritativeReport,
  fetchSealedCluesForReport,
} from "@/services/firestore-server";
import { evaluateVerificationAnswers } from "@/services/gemini";
import { createSafeErrorBody, noStoreInit } from "@/utils/api-security";
import { unsealClues } from "@/utils/crypto";
import { logApiEvent } from "@/utils/logger";
import { sanitizeText } from "@/utils/validation";

export async function POST(req: NextRequest) {
  const guard = await guardApiRoute<{ matchId?: string; answers?: unknown }>(req, {
    route: API_ENDPOINTS.verifyEvaluate,
    ratePrefix: "verify-eval",
    rateLimit: RATE_LIMITS.verifyEvaluate,
    rateLimitMessage: (s) => `Rate limit reached. Please wait ${s}s before trying again.`,
    maxJsonBytes: API_PAYLOAD_LIMITS.defaultJsonBytes,
  });
  if (!guard.ok) return guard.response;

  const { caller, body, requestId, startedAt } = guard;

  try {
    const matchId = typeof body.matchId === "string" ? body.matchId.trim() : "";
    if (!matchId) {
      return NextResponse.json({ error: "matchId is required." }, noStoreInit(400));
    }

    const match = await fetchAuthoritativeMatch(caller!, matchId);
    if (!match) {
      logApiEvent({
        route: API_ENDPOINTS.verifyEvaluate,
        requestId,
        uid: caller!.uid,
        status: 403,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "Match not found or access forbidden." },
        noStoreInit(403)
      );
    }

    if (match.lostOwnerId !== caller!.uid) {
      logApiEvent({
        route: API_ENDPOINTS.verifyEvaluate,
        requestId,
        uid: caller!.uid,
        status: 403,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "Only the lost-item claimant can submit verification answers." },
        noStoreInit(403)
      );
    }

    if (
      match.status !== "candidate" &&
      match.status !== "verification_requested" &&
      match.status !== "rejected"
    ) {
      return NextResponse.json(
        { error: `Verification cannot be submitted when match status is "${match.status}".` },
        noStoreInit(400)
      );
    }

    const attemptsUsed = Number(match.verificationAttempts || 0);
    if (attemptsUsed >= MAX_VERIFICATION_ATTEMPTS) {
      logApiEvent({
        route: API_ENDPOINTS.verifyEvaluate,
        requestId,
        uid: caller!.uid,
        status: 429,
        latencyMs: Date.now() - startedAt,
        meta: { reason: "attempt_limit_reached" },
      });
      return NextResponse.json(
        {
          error: `Maximum ${MAX_VERIFICATION_ATTEMPTS} verification attempts reached for this match.`,
        },
        noStoreInit(429)
      );
    }

    const foundReport = await fetchAuthoritativeReport(caller!, match.foundReportId);
    const sealedClues = await fetchSealedCluesForReport(
      caller!,
      match.foundReportId,
      foundReport
    );
    const clues = sealedClues ? unsealClues(sealedClues) : [];
    const authoritativeQuestions =
      Array.isArray(match.verificationQuestions) &&
      match.verificationQuestions.length > 0
        ? match.verificationQuestions
        : foundReport?.verificationQuestions || [];

    const answers = Array.isArray(body.answers)
      ? body.answers
          .slice(0, FIELD_LIMITS.maxSubmittedAnswers)
          .map(
            (a) => sanitizeText(a, FIELD_LIMITS.answerText) || "(Cannot recall this detail)"
          )
      : [];

    const advisoryEvaluation = await evaluateVerificationAnswers(
      clues,
      authoritativeQuestions,
      answers
    );

    logApiEvent({
      route: API_ENDPOINTS.verifyEvaluate,
      requestId,
      uid: caller!.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: advisoryEvaluation.mode,
      meta: { attemptsUsed: attemptsUsed + 1 },
    });

    return NextResponse.json(
      {
        advisoryEvaluation,
        attemptsUsed: attemptsUsed + 1,
        maxAttempts: MAX_VERIFICATION_ATTEMPTS,
      },
      noStoreInit(200)
    );
  } catch {
    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.verifyEvaluate,
      requestId,
      uid: caller!.uid,
      startedAt,
      errorCode: "eval_failed",
      publicMessage: "Verification evaluation failed. Please retry.",
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

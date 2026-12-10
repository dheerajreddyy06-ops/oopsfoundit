/**
 * @module app/api/verify/questions/route
 * Generates or returns existing privacy-preserving verification prompts
 * strictly for authorized match participants.
 */
import { NextRequest, NextResponse } from "next/server";
import { API_ENDPOINTS, API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { guardApiRoute } from "@/services/api-guard";
import {
  fetchAuthoritativeMatch,
  fetchAuthoritativeReport,
  fetchSealedCluesForReport,
} from "@/services/firestore-server";
import { generateVerificationQuestions } from "@/services/gemini";
import { createSafeErrorBody, noStoreInit } from "@/utils/api-security";
import { unsealClues } from "@/utils/crypto";
import { logApiEvent } from "@/utils/logger";

export async function POST(req: NextRequest) {
  const guard = await guardApiRoute<{ matchId?: string }>(req, {
    route: API_ENDPOINTS.verifyQuestions,
    ratePrefix: "verify-questions",
    rateLimit: RATE_LIMITS.verifyQuestions,
    rateLimitMessage: (s) => `Too many verification requests. Wait ${s}s and retry.`,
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
        route: API_ENDPOINTS.verifyQuestions,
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

    const foundReport = await fetchAuthoritativeReport(caller!, match.foundReportId);
    if (!foundReport) {
      return NextResponse.json(
        { error: "Associated found report could not be loaded." },
        noStoreInit(404)
      );
    }

    if (
      Array.isArray(foundReport.verificationQuestions) &&
      foundReport.verificationQuestions.length > 0
    ) {
      logApiEvent({
        route: API_ENDPOINTS.verifyQuestions,
        requestId,
        uid: caller!.uid,
        status: 200,
        latencyMs: Date.now() - startedAt,
        mode: "cached",
      });
      return NextResponse.json(
        {
          questions: foundReport.verificationQuestions,
          mode: "cached",
        },
        noStoreInit(200)
      );
    }

    const sealedClues = await fetchSealedCluesForReport(
      caller!,
      match.foundReportId,
      foundReport
    );
    const clues = sealedClues ? unsealClues(sealedClues) : [];
    const { questions, mode } = await generateVerificationQuestions(
      clues,
      foundReport.title || "Item",
      foundReport.category || "Other"
    );

    logApiEvent({
      route: API_ENDPOINTS.verifyQuestions,
      requestId,
      uid: caller!.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode,
    });

    return NextResponse.json({ questions, mode }, noStoreInit(200));
  } catch {
    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.verifyQuestions,
      requestId,
      uid: caller!.uid,
      startedAt,
      errorCode: "questions_failed",
      publicMessage: "Question generation failed. Please retry.",
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

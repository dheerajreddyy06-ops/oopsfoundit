import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { verifyRequestCaller } from "@/services/auth-verify";
import {
  MAX_VERIFICATION_ATTEMPTS,
  fetchAuthoritativeMatch,
  fetchAuthoritativeReport,
  fetchSealedCluesForReport,
} from "@/services/firestore-server";
import { evaluateVerificationAnswers } from "@/services/gemini";
import { unsealClues } from "@/utils/crypto";
import { logApiEvent } from "@/utils/logger";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";
import { sanitizeText } from "@/utils/validation";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  const caller = await verifyRequestCaller(req);
  if (!caller) {
    logApiEvent({
      route: "/api/verify/evaluate",
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(
    `verify-eval:${caller.uid}:${getClientIp(req)}`,
    RATE_LIMITS.verifyEvaluate.max,
    RATE_LIMITS.verifyEvaluate.windowMs
  );
  if (!rl.allowed) {
    logApiEvent({
      route: "/api/verify/evaluate",
      requestId,
      uid: caller.uid,
      status: 429,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      {
        error: `Rate limit reached. Please wait ${rl.retryAfterSeconds}s before trying again.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const bodyResult = await readBoundedJson<{
    matchId?: string;
    answers?: unknown;
  }>(req, API_PAYLOAD_LIMITS.defaultJsonBytes);

  if (!bodyResult.ok) {
    logApiEvent({
      route: "/api/verify/evaluate",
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
    const matchId =
      typeof bodyResult.data.matchId === "string"
        ? bodyResult.data.matchId.trim()
        : "";
    if (!matchId) {
      return NextResponse.json(
        { error: "matchId is required." },
        { status: 400 }
      );
    }

    const match = await fetchAuthoritativeMatch(caller, matchId);
    if (!match) {
      logApiEvent({
        route: "/api/verify/evaluate",
        requestId,
        uid: caller.uid,
        status: 403,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "Match not found or access forbidden." },
        { status: 403 }
      );
    }

    if (match.lostOwnerId !== caller.uid) {
      logApiEvent({
        route: "/api/verify/evaluate",
        requestId,
        uid: caller.uid,
        status: 403,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "Only the lost-item claimant can submit verification answers." },
        { status: 403 }
      );
    }

    if (
      match.status !== "candidate" &&
      match.status !== "verification_requested" &&
      match.status !== "rejected"
    ) {
      return NextResponse.json(
        { error: `Verification cannot be submitted when match status is "${match.status}".` },
        { status: 400 }
      );
    }

    const attemptsUsed = Number(match.verificationAttempts || 0);
    if (attemptsUsed >= MAX_VERIFICATION_ATTEMPTS) {
      logApiEvent({
        route: "/api/verify/evaluate",
        requestId,
        uid: caller.uid,
        status: 429,
        latencyMs: Date.now() - startedAt,
        meta: { reason: "attempt_limit_reached" },
      });
      return NextResponse.json(
        {
          error: `Maximum ${MAX_VERIFICATION_ATTEMPTS} verification attempts reached for this match.`,
        },
        { status: 429 }
      );
    }

    const foundReport = await fetchAuthoritativeReport(
      caller,
      match.foundReportId
    );
    const sealedClues = await fetchSealedCluesForReport(
      caller,
      match.foundReportId,
      foundReport
    );

    const clues = sealedClues ? unsealClues(sealedClues) : [];
    const authoritativeQuestions =
      Array.isArray(match.verificationQuestions) &&
      match.verificationQuestions.length > 0
        ? match.verificationQuestions
        : foundReport?.verificationQuestions || [];

    const answers = Array.isArray(bodyResult.data.answers)
      ? bodyResult.data.answers
          .slice(0, 10)
          .map((a) => sanitizeText(a, 500) || "(Cannot recall this detail)")
      : [];

    const advisoryEvaluation = await evaluateVerificationAnswers(
      clues,
      authoritativeQuestions,
      answers
    );

    logApiEvent({
      route: "/api/verify/evaluate",
      requestId,
      uid: caller.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: advisoryEvaluation.mode,
      meta: { attemptsUsed: attemptsUsed + 1 },
    });

    return NextResponse.json({
      advisoryEvaluation,
      attemptsUsed: attemptsUsed + 1,
      maxAttempts: MAX_VERIFICATION_ATTEMPTS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Verification evaluation failed.";
    logApiEvent({
      route: "/api/verify/evaluate",
      requestId,
      uid: caller.uid,
      status: 500,
      latencyMs: Date.now() - startedAt,
      meta: { errorCode: "eval_failed" },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

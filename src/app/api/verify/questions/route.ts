import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import { verifyRequestCaller } from "@/services/auth-verify";
import {
  fetchAuthoritativeMatch,
  fetchAuthoritativeReport,
  fetchSealedCluesForReport,
} from "@/services/firestore-server";
import { generateVerificationQuestions } from "@/services/gemini";
import { unsealClues } from "@/utils/crypto";
import { logApiEvent } from "@/utils/logger";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  const caller = await verifyRequestCaller(req);
  if (!caller) {
    logApiEvent({
      route: "/api/verify/questions",
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(
    `verify-questions:${caller.uid}:${getClientIp(req)}`,
    RATE_LIMITS.verifyQuestions.max,
    RATE_LIMITS.verifyQuestions.windowMs
  );
  if (!rl.allowed) {
    logApiEvent({
      route: "/api/verify/questions",
      requestId,
      uid: caller.uid,
      status: 429,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      {
        error: `Too many verification requests. Wait ${rl.retryAfterSeconds}s and retry.`,
      },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const bodyResult = await readBoundedJson<{ matchId?: string }>(
    req,
    API_PAYLOAD_LIMITS.defaultJsonBytes
  );
  if (!bodyResult.ok) {
    logApiEvent({
      route: "/api/verify/questions",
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
        route: "/api/verify/questions",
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

    const foundReport = await fetchAuthoritativeReport(
      caller,
      match.foundReportId
    );
    if (!foundReport) {
      return NextResponse.json(
        { error: "Associated found report could not be loaded." },
        { status: 404 }
      );
    }

    // Reuse previously generated non-leaking questions if already stored
    if (
      Array.isArray(foundReport.verificationQuestions) &&
      foundReport.verificationQuestions.length > 0
    ) {
      logApiEvent({
        route: "/api/verify/questions",
        requestId,
        uid: caller.uid,
        status: 200,
        latencyMs: Date.now() - startedAt,
        mode: "cached-questions",
      });
      return NextResponse.json({
        questions: foundReport.verificationQuestions,
        mode: "gemini-ai",
      });
    }

    const sealedClues = await fetchSealedCluesForReport(
      caller,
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
      route: "/api/verify/questions",
      requestId,
      uid: caller.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode,
    });

    return NextResponse.json({ questions, mode });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Question generation failed.";
    logApiEvent({
      route: "/api/verify/questions",
      requestId,
      uid: caller.uid,
      status: 500,
      latencyMs: Date.now() - startedAt,
      meta: { errorCode: "questions_failed" },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

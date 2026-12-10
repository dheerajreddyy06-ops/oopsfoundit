import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  API_PAYLOAD_LIMITS,
  RATE_LIMITS,
  SECURITY_LIMITS,
} from "@/config/limits";
import { MATCHING_THRESHOLDS } from "@/config/matching";
import { verifyRequestCaller } from "@/services/auth-verify";
import {
  fetchAuthoritativeCandidates,
  fetchAuthoritativeReport,
  fetchCallerExistingMatchPairs,
} from "@/services/firestore-server";
import { evaluateMatchWithGemini } from "@/services/gemini";
import type { ItemReport, MatchingMode, SubScores } from "@/types";
import { logApiEvent } from "@/utils/logger";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";
import {
  buildFallbackExplanation,
  computeDeterministicSubScores,
  computeWeightedScore,
} from "@/utils/scoring";

export interface RankedMatchResult {
  lostReportId: string;
  foundReportId: string;
  lostOwnerId: string;
  foundOwnerId: string;
  confidenceScore: number;
  subScores: SubScores;
  explanation: string;
  matchingMode: MatchingMode;
  verificationQuestions: string[];
}

const MATCH_BATCH_CONCURRENCY = SECURITY_LIMITS.matchBatchConcurrency;
const GEMINI_PAIR_TIMEOUT_MS = SECURITY_LIMITS.geminiPairTimeoutMs;

async function evaluatePairWithTimeout(
  lost: ItemReport,
  found: ItemReport,
  subScores: SubScores
): Promise<{
  confidenceScore: number;
  subScores: SubScores;
  explanation: string;
  matchingMode: MatchingMode;
}> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeoutPromise = new Promise<{
    confidenceScore: number;
    subScores: SubScores;
    explanation: string;
    matchingMode: MatchingMode;
  }>((resolve) => {
    timer = setTimeout(() => {
      resolve({
        confidenceScore: computeWeightedScore(subScores),
        subScores,
        explanation: buildFallbackExplanation(lost, found, subScores),
        matchingMode: "deterministic-fallback",
      });
    }, GEMINI_PAIR_TIMEOUT_MS);
  });

  try {
    return await Promise.race([
      evaluateMatchWithGemini(lost, found, subScores),
      timeoutPromise,
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  const startedAt = Date.now();
  const requestId = crypto.randomUUID();

  const caller = await verifyRequestCaller(req);
  if (!caller) {
    logApiEvent({
      route: "/api/match",
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rl = checkRateLimit(
    `match:${caller.uid}:${getClientIp(req)}`,
    RATE_LIMITS.match.max,
    RATE_LIMITS.match.windowMs
  );
  if (!rl.allowed) {
    logApiEvent({
      route: "/api/match",
      requestId,
      uid: caller.uid,
      status: 429,
      latencyMs: Date.now() - startedAt,
    });
    return NextResponse.json(
      {
        error: `Too many match scans. Please wait ${rl.retryAfterSeconds}s and try again.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  const bodyResult = await readBoundedJson<{
    sourceReportId?: string;
    candidateReportIds?: string[];
  }>(req, API_PAYLOAD_LIMITS.defaultJsonBytes);

  if (!bodyResult.ok) {
    logApiEvent({
      route: "/api/match",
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
    const sourceReportId =
      typeof bodyResult.data.sourceReportId === "string"
        ? bodyResult.data.sourceReportId.trim()
        : "";
    if (!sourceReportId) {
      logApiEvent({
        route: "/api/match",
        requestId,
        uid: caller.uid,
        status: 400,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "sourceReportId is required." },
        { status: 400 }
      );
    }

    const source = await fetchAuthoritativeReport(caller, sourceReportId);
    if (!source) {
      logApiEvent({
        route: "/api/match",
        requestId,
        uid: caller.uid,
        status: 404,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "Source report not found." },
        { status: 404 }
      );
    }

    if (source.ownerId !== caller.uid) {
      logApiEvent({
        route: "/api/match",
        requestId,
        uid: caller.uid,
        status: 403,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "You can only run match scans for your own reports." },
        { status: 403 }
      );
    }

    const oppositeType = source.type === "lost" ? "found" : "lost";
    const [candidates, existingPairs] = await Promise.all([
      fetchAuthoritativeCandidates(
        caller,
        oppositeType,
        bodyResult.data.candidateReportIds
      ),
      fetchCallerExistingMatchPairs(caller),
    ]);

    const eligible = candidates.filter((c) => {
      if (!c || c.id === source.id || c.type !== oppositeType) return false;
      if (c.status === "recovered" || c.ownerId === source.ownerId) return false;
      const lostId = source.type === "lost" ? source.id : c.id;
      const foundId = source.type === "found" ? source.id : c.id;
      return !existingPairs.has(`${lostId}::${foundId}`);
    });

    const preScored = eligible
      .map((candidate) => {
        const lost = source.type === "lost" ? source : candidate;
        const found = source.type === "found" ? source : candidate;
        const subScores = computeDeterministicSubScores(lost, found);
        const baseline = computeWeightedScore(subScores);
        return { lost, found, subScores, baseline };
      })
      .sort((a, b) => b.baseline - a.baseline)
      .slice(0, MATCHING_THRESHOLDS.maxCandidatesToEvaluate)
      .filter((pair, _, arr) => !(pair.baseline < 0.2 && arr.length > 3));

    const evaluated: RankedMatchResult[] = [];

    for (let i = 0; i < preScored.length; i += MATCH_BATCH_CONCURRENCY) {
      const batch = preScored.slice(i, i + MATCH_BATCH_CONCURRENCY);
      const settled = await Promise.allSettled(
        batch.map(async (pair) => {
          const result = await evaluatePairWithTimeout(
            pair.lost,
            pair.found,
            pair.subScores
          );
          return { pair, result };
        })
      );

      for (const entry of settled) {
        if (entry.status !== "fulfilled") continue;
        const { pair, result } = entry.value;
        if (result.confidenceScore >= MATCHING_THRESHOLDS.candidateMin) {
          evaluated.push({
            lostReportId: pair.lost.id,
            foundReportId: pair.found.id,
            lostOwnerId: pair.lost.ownerId,
            foundOwnerId: pair.found.ownerId,
            confidenceScore: result.confidenceScore,
            subScores: result.subScores,
            explanation: result.explanation,
            matchingMode: result.matchingMode,
            verificationQuestions: pair.found.verificationQuestions || [],
          });
        }
      }
    }

    evaluated.sort((a, b) => b.confidenceScore - a.confidenceScore);

    const dominantMode = evaluated.some((m) => m.matchingMode === "gemini-ai")
      ? "gemini-ai"
      : "deterministic-fallback";

    logApiEvent({
      route: "/api/match",
      requestId,
      uid: caller.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: dominantMode,
      meta: {
        eligibleCount: eligible.length,
        evaluatedCount: preScored.length,
        matchCount: evaluated.length,
      },
    });

    return NextResponse.json({
      matches: evaluated,
      thresholds: MATCHING_THRESHOLDS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Matching evaluation failed.";
    logApiEvent({
      route: "/api/match",
      requestId,
      uid: caller.uid,
      status: 500,
      latencyMs: Date.now() - startedAt,
      meta: { errorCode: "match_failed" },
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

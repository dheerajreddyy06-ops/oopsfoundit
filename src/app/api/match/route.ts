/**
 * @module app/api/match/route
 * Evaluates opposite-type reports using linear 5-factor deterministic pre-scoring
 * followed by bounded-concurrency Gemini semantic refinement.
 */
import { NextRequest, NextResponse } from "next/server";
import {
  API_ENDPOINTS,
  API_PAYLOAD_LIMITS,
  RATE_LIMITS,
  SECURITY_LIMITS,
} from "@/config/limits";
import { MATCHING_THRESHOLDS, SCORING_CONFIG } from "@/config/matching";
import { guardApiRoute } from "@/services/api-guard";
import {
  fetchAuthoritativeCandidates,
  fetchAuthoritativeReport,
  fetchCallerExistingMatchPairs,
} from "@/services/firestore-server";
import { evaluateMatchWithGemini } from "@/services/gemini";
import type { ItemReport, MatchingMode, SubScores } from "@/types";
import { createSafeErrorBody, noStoreInit } from "@/utils/api-security";
import { logApiEvent } from "@/utils/logger";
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
    }, SECURITY_LIMITS.geminiPairTimeoutMs);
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
  const guard = await guardApiRoute<{
    sourceReportId?: string;
    candidateReportIds?: string[];
  }>(req, {
    route: API_ENDPOINTS.match,
    ratePrefix: "match",
    rateLimit: RATE_LIMITS.match,
    rateLimitMessage: (s) => `Too many match scans. Please wait ${s}s and try again.`,
    maxJsonBytes: API_PAYLOAD_LIMITS.defaultJsonBytes,
  });
  if (!guard.ok) return guard.response;

  const { caller, body, requestId, startedAt } = guard;

  try {
    const sourceReportId =
      typeof body.sourceReportId === "string" ? body.sourceReportId.trim() : "";
    if (!sourceReportId) {
      return NextResponse.json(
        { error: "sourceReportId is required." },
        noStoreInit(400)
      );
    }

    const source = await fetchAuthoritativeReport(caller!, sourceReportId);
    if (!source) {
      return NextResponse.json(
        { error: "Source report not found." },
        noStoreInit(404)
      );
    }

    if (source.ownerId !== caller!.uid) {
      logApiEvent({
        route: API_ENDPOINTS.match,
        requestId,
        uid: caller!.uid,
        status: 403,
        latencyMs: Date.now() - startedAt,
      });
      return NextResponse.json(
        { error: "You can only run match scans for your own reports." },
        noStoreInit(403)
      );
    }

    const oppositeType = source.type === "lost" ? "found" : "lost";
    const [candidates, existingPairs] = await Promise.all([
      fetchAuthoritativeCandidates(caller!, oppositeType, body.candidateReportIds),
      fetchCallerExistingMatchPairs(caller!),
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
      .filter(
        (pair, _, arr) =>
          !(
            pair.baseline < SCORING_CONFIG.preFilterMinBaseline &&
            arr.length > SCORING_CONFIG.preFilterMinArrayLength
          )
      );

    const evaluated: RankedMatchResult[] = [];
    const batchSize = SECURITY_LIMITS.matchBatchConcurrency;

    for (let i = 0; i < preScored.length; i += batchSize) {
      const batch = preScored.slice(i, i + batchSize);
      const settled = await Promise.allSettled(
        batch.map(async (pair) => ({
          pair,
          result: await evaluatePairWithTimeout(pair.lost, pair.found, pair.subScores),
        }))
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

    const dominantMode: MatchingMode = evaluated.some(
      (m) => m.matchingMode === "gemini-ai"
    )
      ? "gemini-ai"
      : "deterministic-fallback";

    logApiEvent({
      route: API_ENDPOINTS.match,
      requestId,
      uid: caller!.uid,
      status: 200,
      latencyMs: Date.now() - startedAt,
      mode: dominantMode,
      meta: {
        eligibleCount: eligible.length,
        evaluatedCount: preScored.length,
        matchCount: evaluated.length,
      },
    });

    return NextResponse.json(
      {
        matches: evaluated,
        thresholds: MATCHING_THRESHOLDS,
      },
      noStoreInit(200)
    );
  } catch {
    const safe = createSafeErrorBody({
      route: API_ENDPOINTS.match,
      requestId,
      uid: caller!.uid,
      startedAt,
      errorCode: "match_failed",
      publicMessage: "Matching evaluation failed. Please retry.",
    });
    return NextResponse.json(safe.body, noStoreInit(safe.status));
  }
}

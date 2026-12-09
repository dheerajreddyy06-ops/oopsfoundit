import { NextRequest, NextResponse } from "next/server";
import { MATCHING_THRESHOLDS } from "@/config/matching";
import { verifyRequestCaller } from "@/services/auth-verify";
import { evaluateMatchWithGemini } from "@/services/gemini";
import type { ItemReport, MatchingMode, SubScores } from "@/types";
import {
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

export async function POST(req: NextRequest) {
  const caller = await verifyRequestCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      sourceReport?: ItemReport;
      candidateReports?: ItemReport[];
    };

    const source = body.sourceReport;
    const candidates = Array.isArray(body.candidateReports)
      ? body.candidateReports
      : [];

    if (!source || !source.id || (source.type !== "lost" && source.type !== "found")) {
      return NextResponse.json(
        { error: "Valid sourceReport is required." },
        { status: 400 }
      );
    }

    // Filter opposite-type active/matched reports (avoid self-matching same user if desired, or allow distinct reports)
    const oppositeType = source.type === "lost" ? "found" : "lost";
    const eligible = candidates.filter(
      (c) =>
        c &&
        c.id !== source.id &&
        c.type === oppositeType &&
        c.status !== "recovered" &&
        c.ownerId !== source.ownerId
    );

    const preScored = eligible
      .map((candidate) => {
        const lost = source.type === "lost" ? source : candidate;
        const found = source.type === "found" ? source : candidate;
        const subScores = computeDeterministicSubScores(lost, found);
        const baseline = computeWeightedScore(subScores);
        return { lost, found, subScores, baseline };
      })
      .sort((a, b) => b.baseline - a.baseline)
      .slice(0, MATCHING_THRESHOLDS.maxCandidatesToEvaluate);

    const evaluated: RankedMatchResult[] = [];
    for (const pair of preScored) {
      // Skip candidates far below minimum plausibility unless there are very few
      if (pair.baseline < 0.2 && preScored.length > 3) {
        continue;
      }

      const result = await evaluateMatchWithGemini(
        pair.lost,
        pair.found,
        pair.subScores
      );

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

    evaluated.sort((a, b) => b.confidenceScore - a.confidenceScore);

    return NextResponse.json({
      matches: evaluated,
      thresholds: MATCHING_THRESHOLDS,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Matching evaluation failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

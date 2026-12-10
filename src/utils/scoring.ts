/**
 * Configurable weighted scoring engine across Visual, Description, Category,
 * Location, and Time dimensions, plus deterministic explanation & fallback evaluators.
 */
import { SECURITY_LIMITS } from "@/config/limits";
import { MATCHING_WEIGHTS, SCORING_CONFIG } from "@/config/matching";
import type {
  AdvisoryEvaluation,
  ItemReport,
  PrivateClue,
  SubScores,
} from "@/types";

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "and",
  "or",
  "of",
  "in",
  "on",
  "at",
  "to",
  "with",
  "near",
  "by",
  "for",
  "my",
  "lost",
  "found",
  "item",
  "it",
  "is",
  "was",
]);

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((token) => token.length >= SCORING_CONFIG.minTokenLength && !STOP_WORDS.has(token));
}

function hasSubstringMatch(token: string, candidates: Set<string>): boolean {
  const minLength = SCORING_CONFIG.substringMatchMinLength;
  for (const candidate of candidates) {
    if ((token.length >= minLength && candidate.includes(token)) ||
        (candidate.length >= minLength && token.includes(candidate))) {
      return true;
    }
  }
  return false;
}

/**
 * Computes token similarity blending Jaccard overlap and partial substring hits
 * so short queries (e.g., "Sony Headphones") still score fairly against detailed titles.
 */
export function computeTokenSimilarity(aText: string, bText: string): number {
  const aTokens = new Set(tokenize(aText));
  const bTokens = new Set(tokenize(bText));
  if (!aTokens.size || !bTokens.size) return 0;

  let overlap = 0;
  let exactOverlap = 0;
  for (const token of aTokens) {
    if (bTokens.has(token)) {
      exactOverlap += 1;
      overlap += 1;
    } else if (hasSubstringMatch(token, bTokens)) {
      overlap += 1;
    }
  }

  // Only exact duplicates reduce the union, even when substring matches count toward overlap.
  const jaccard = overlap / (aTokens.size + bTokens.size - exactOverlap);
  const containment = overlap / Math.min(aTokens.size, bTokens.size);
  const blended =
    SCORING_CONFIG.tokenSimilarityJaccardWeight * jaccard +
    SCORING_CONFIG.tokenSimilarityContainmentWeight * containment;
  return Math.min(1, Number(blended.toFixed(3)));
}

function visualText({ extractedAttributes }: ItemReport): string {
  const { colors, material, brandOrModel, distinguishingMarks, summary } = extractedAttributes;
  return [...colors, material, brandOrModel, ...distinguishingMarks, summary]
    .filter(Boolean)
    .join(" ");
}

export function computeVisualScore(lost: ItemReport, found: ItemReport): number {
  const lostVisual = visualText(lost);
  const foundVisual = visualText(found);

  if (!lostVisual.trim() || !foundVisual.trim()) {
    return (
      computeTokenSimilarity(lost.title, found.title) *
      SCORING_CONFIG.visualMissingFallbackMultiplier
    );
  }
  return computeTokenSimilarity(lostVisual, foundVisual);
}

export function computeDescriptionScore(lost: ItemReport, found: ItemReport): number {
  const lostText = `${lost.title} ${lost.description}`;
  const foundText = `${found.title} ${found.description}`;
  return computeTokenSimilarity(lostText, foundText);
}

export function computeCategoryScore(lost: ItemReport, found: ItemReport): number {
  if (lost.category === found.category) return 1;
  if (lost.category === "Other" || found.category === "Other") {
    return SCORING_CONFIG.otherCategoryScore;
  }
  return 0;
}

export function computeLocationScore(lost: ItemReport, found: ItemReport): number {
  const lostLoc = `${lost.locationArea} ${lost.locationLandmark}`;
  const foundLoc = `${found.locationArea} ${found.locationLandmark}`;
  return computeTokenSimilarity(lostLoc, foundLoc);
}

export function computeTimeScore(lost: ItemReport, found: ItemReport): number {
  const lostMs = Date.parse(lost.eventDate);
  const foundMs = Date.parse(found.eventDate);
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) {
    return SCORING_CONFIG.invalidDateNeutralScore;
  }

  const diffHours = (foundMs - lostMs) / SECURITY_LIMITS.msPerHour;
  // Found slightly before reported lost time (clock / estimate variance within grace hours) still plausible
  if (diffHours < SCORING_CONFIG.negativeHourGraceHours) {
    const daysBefore = Math.abs(diffHours) / SECURITY_LIMITS.hoursPerDay;
    if (daysBefore > SCORING_CONFIG.preLossMaxDaysBeforeFloor) {
      return SCORING_CONFIG.timeTailScore;
    }
    const decayed =
      SCORING_CONFIG.preLossBaseScore - daysBefore * SCORING_CONFIG.preLossDailyDecay;
    return Number(Math.max(SCORING_CONFIG.preLossFloorScore, decayed).toFixed(3));
  }

  const absDays = Math.abs(diffHours) / SECURITY_LIMITS.hoursPerDay;
  for (const bucket of SCORING_CONFIG.timeBuckets) {
    if (absDays <= bucket.maxDays) return bucket.score;
  }
  return SCORING_CONFIG.timeTailScore;
}

export function computeDeterministicSubScores(
  lost: ItemReport,
  found: ItemReport
): SubScores {
  return {
    visual: Number(computeVisualScore(lost, found).toFixed(2)),
    description: Number(computeDescriptionScore(lost, found).toFixed(2)),
    category: Number(computeCategoryScore(lost, found).toFixed(2)),
    location: Number(computeLocationScore(lost, found).toFixed(2)),
    time: Number(computeTimeScore(lost, found).toFixed(2)),
  };
}

export function computeWeightedScore(subScores: SubScores): number {
  const total =
    subScores.visual * MATCHING_WEIGHTS.visual +
    subScores.description * MATCHING_WEIGHTS.description +
    subScores.category * MATCHING_WEIGHTS.category +
    subScores.location * MATCHING_WEIGHTS.location +
    subScores.time * MATCHING_WEIGHTS.time;
  return Number(Math.min(1, Math.max(0, total)).toFixed(2));
}

export function buildFallbackExplanation(
  lost: ItemReport,
  found: ItemReport,
  subScores: SubScores
): string {
  const reasons: string[] = [];
  if (subScores.category >= SCORING_CONFIG.explanationThresholdCategory) {
    reasons.push(`both reports are categorized under ${lost.category}`);
  }
  if (subScores.visual >= SCORING_CONFIG.explanationThresholdVisual) {
    reasons.push("visual attributes (color, brand/model, or markings) show strong overlap");
  }
  if (subScores.description >= SCORING_CONFIG.explanationThresholdDescription) {
    reasons.push("titles and item descriptions share key identifying terms");
  }
  if (subScores.location >= SCORING_CONFIG.explanationThresholdLocation) {
    reasons.push(
      `locations overlap near "${found.locationArea}" (${found.locationLandmark})`
    );
  }
  if (subScores.time >= SCORING_CONFIG.explanationThresholdTime) {
    reasons.push("reported timestamps fall closely together");
  }

  const summaryBody =
    reasons.length > 0
      ? reasons.join("; ")
      : "partial attribute overlap detected across category and timeline";

  return `Deterministic Fallback Analysis: ${summaryBody}. Human ownership verification is still required before unlocking handoff details.`;
}

export function evaluateAnswersFallback(
  clues: PrivateClue[],
  answers: string[]
): AdvisoryEvaluation {
  if (clues.length === 0) {
    return {
      score: SCORING_CONFIG.fallbackNoCluesScore,
      verdict: "uncertain",
      summary:
        "Deterministic Fallback: No structured clues were available for automated comparison. Please review claimant answers manually.",
      mode: "deterministic-fallback",
    };
  }

  let answeredSum = 0;
  let answeredCount = 0;
  for (let i = 0; i < clues.length; i += 1) {
    const expected = clues[i]?.expectedDetail || "";
    const raw = (answers[i] || "").trim();
    if (!raw || raw === "(Cannot recall this detail)") {
      continue;
    }
    answeredCount += 1;
    answeredSum += computeTokenSimilarity(expected, raw);
  }

  if (answeredCount === 0) {
    return {
      score: SCORING_CONFIG.fallbackNoAnswersScore,
      verdict: "unlikely",
      summary:
        "Deterministic Fallback Advisory: Claimant did not recall any of the private clues. Finder manual review required.",
      mode: "deterministic-fallback",
    };
  }

  const answeredAvg = answeredSum / answeredCount;
  const coverageFactor =
    SCORING_CONFIG.fallbackCoverageFloor +
    SCORING_CONFIG.fallbackCoverageSpan * (answeredCount / clues.length);
  const avgScore = Number(Math.min(1, answeredAvg * coverageFactor).toFixed(2));
  const verdict =
    avgScore >= SCORING_CONFIG.fallbackLikelyVerdictMin
      ? "likely_owner"
      : avgScore >= SCORING_CONFIG.fallbackUncertainVerdictMin
        ? "uncertain"
        : "unlikely";

  return {
    score: avgScore,
    verdict,
    summary: `Deterministic Fallback Advisory (${Math.round(avgScore * 100)}% approximate/partial recall match across ${answeredCount}/${clues.length} answered clue(s)). Advisory only — Finder confirmation required.`,
    mode: "deterministic-fallback",
  };
}

/**
 * Configurable weighted scoring engine across Visual, Description, Category,
 * Location, and Time dimensions, plus deterministic explanation & fallback evaluators.
 */
import { MATCHING_WEIGHTS } from "@/config/matching";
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
    .filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

/**
 * Computes token similarity blending Jaccard overlap and partial substring hits
 * so short queries (e.g., "Sony Headphones") still score fairly against detailed titles.
 */
export function computeTokenSimilarity(aText: string, bText: string): number {
  const aTokens = Array.from(new Set(tokenize(aText)));
  const bTokens = Array.from(new Set(tokenize(bText)));
  if (aTokens.length === 0 || bTokens.length === 0) return 0;

  let overlap = 0;
  for (const tokenA of aTokens) {
    if (
      bTokens.some(
        (tokenB) =>
          tokenB === tokenA ||
          (tokenA.length >= 4 && tokenB.includes(tokenA)) ||
          (tokenB.length >= 4 && tokenA.includes(tokenB))
      )
    ) {
      overlap += 1;
    }
  }

  const unionCount = new Set([...aTokens, ...bTokens]).size;
  const jaccard = unionCount > 0 ? overlap / unionCount : 0;
  const containment = overlap / Math.min(aTokens.length, bTokens.length);
  return Math.min(1, Number((0.45 * jaccard + 0.55 * containment).toFixed(3)));
}

export function computeVisualScore(lost: ItemReport, found: ItemReport): number {
  const lostVisual = [
    ...lost.extractedAttributes.colors,
    lost.extractedAttributes.material,
    lost.extractedAttributes.brandOrModel,
    ...lost.extractedAttributes.distinguishingMarks,
    lost.extractedAttributes.summary,
  ]
    .filter(Boolean)
    .join(" ");

  const foundVisual = [
    ...found.extractedAttributes.colors,
    found.extractedAttributes.material,
    found.extractedAttributes.brandOrModel,
    ...found.extractedAttributes.distinguishingMarks,
    found.extractedAttributes.summary,
  ]
    .filter(Boolean)
    .join(" ");

  if (!lostVisual.trim() || !foundVisual.trim()) {
    return computeTokenSimilarity(lost.title, found.title) * 0.7;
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
  if (lost.category === "Other" || found.category === "Other") return 0.35;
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
  if (Number.isNaN(lostMs) || Number.isNaN(foundMs)) return 0.5;

  const diffHours = (foundMs - lostMs) / (1000 * 60 * 60);
  // Found slightly before reported lost time (clock / estimate variance within 12h) still plausible
  if (diffHours < -12) {
    const daysBefore = Math.abs(diffHours) / 24;
    return daysBefore > 7 ? 0.1 : Number(Math.max(0.15, 0.6 - daysBefore * 0.08).toFixed(3));
  }

  const absDays = Math.abs(diffHours) / 24;
  if (absDays <= 1) return 1;
  if (absDays <= 3) return 0.85;
  if (absDays <= 7) return 0.68;
  if (absDays <= 14) return 0.45;
  if (absDays <= 30) return 0.25;
  return 0.1;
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
  if (subScores.category >= 0.9) {
    reasons.push(`both reports are categorized under ${lost.category}`);
  }
  if (subScores.visual >= 0.45) {
    reasons.push("visual attributes (color, brand/model, or markings) show strong overlap");
  }
  if (subScores.description >= 0.4) {
    reasons.push("titles and item descriptions share key identifying terms");
  }
  if (subScores.location >= 0.4) {
    reasons.push(
      `locations overlap near "${found.locationArea}" (${found.locationLandmark})`
    );
  }
  if (subScores.time >= 0.7) {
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
      score: 0.5,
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
      score: 0.2,
      verdict: "unlikely",
      summary:
        "Deterministic Fallback Advisory: Claimant did not recall any of the private clues. Finder manual review required.",
      mode: "deterministic-fallback",
    };
  }

  const answeredAvg = answeredSum / answeredCount;
  const coverageFactor = 0.75 + 0.25 * (answeredCount / clues.length);
  const avgScore = Number(Math.min(1, answeredAvg * coverageFactor).toFixed(2));
  const verdict =
    avgScore >= 0.45 ? "likely_owner" : avgScore >= 0.22 ? "uncertain" : "unlikely";

  return {
    score: avgScore,
    verdict,
    summary: `Deterministic Fallback Advisory (${Math.round(avgScore * 100)}% approximate/partial recall match across ${answeredCount}/${clues.length} answered clue(s)). Advisory only — Finder confirmation required.`,
    mode: "deterministic-fallback",
  };
}

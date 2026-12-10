import { cleanEnvValue, envFloat, envInt } from "@/config/limits";
import type { ItemCategory } from "@/types";

export const ITEM_CATEGORIES: readonly ItemCategory[] = [
  "Electronics",
  "Wallets & Bags",
  "Keys",
  "Documents & IDs",
  "Jewelry & Accessories",
  "Clothing",
  "Other",
] as const;

/**
 * Configurable matching weights (must sum to 1.0).
 * Stored cleanly in config with optional environment overrides.
 */
export const MATCHING_WEIGHTS = {
  visual: envFloat("MATCH_WEIGHT_VISUAL", 0.3),
  description: envFloat("MATCH_WEIGHT_DESCRIPTION", 0.25),
  category: envFloat("MATCH_WEIGHT_CATEGORY", 0.15),
  location: envFloat("MATCH_WEIGHT_LOCATION", 0.15),
  time: envFloat("MATCH_WEIGHT_TIME", 0.15),
} as const;

export const MATCHING_THRESHOLDS = {
  candidateMin: envFloat("MATCH_CANDIDATE_MIN", 0.45),
  highConfidence: envFloat("MATCH_HIGH_CONFIDENCE", 0.75),
  maxCandidatesToEvaluate: envInt("MAX_CANDIDATES_TO_EVALUATE", 10),
} as const;

/**
 * Configurable constants for deterministic scoring, time decay, and fallback evaluation.
 */
export const SCORING_CONFIG = {
  minTokenLength: 2,
  substringMatchMinLength: 4,
  tokenSimilarityJaccardWeight: 0.45,
  tokenSimilarityContainmentWeight: 0.55,
  visualMissingFallbackMultiplier: 0.7,
  otherCategoryScore: 0.35,
  invalidDateNeutralScore: 0.5,
  negativeHourGraceHours: -12,
  preLossFloorScore: 0.15,
  preLossBaseScore: 0.6,
  preLossDailyDecay: 0.08,
  preLossMaxDaysBeforeFloor: 7,
  timeBuckets: [
    { maxDays: 1, score: 1 },
    { maxDays: 3, score: 0.85 },
    { maxDays: 7, score: 0.68 },
    { maxDays: 14, score: 0.45 },
    { maxDays: 30, score: 0.25 },
  ] as const,
  timeTailScore: 0.1,
  fallbackCoverageFloor: 0.75,
  fallbackCoverageSpan: 0.25,
  fallbackLikelyVerdictMin: 0.45,
  fallbackUncertainVerdictMin: 0.22,
  fallbackNoCluesScore: 0.5,
  fallbackNoAnswersScore: 0.2,
  geminiFallbackNeutralScore: 0.5,
  geminiLikelyVerdictMin: 0.65,
  geminiUncertainVerdictMin: 0.35,
  explanationThresholdCategory: 0.9,
  explanationThresholdVisual: 0.45,
  explanationThresholdDescription: 0.4,
  explanationThresholdLocation: 0.4,
  explanationThresholdTime: 0.7,
  preFilterMinBaseline: 0.2,
  preFilterMinArrayLength: 3,
} as const;

export const DEFAULT_GEMINI_MODEL =
  cleanEnvValue(typeof process !== "undefined" ? process.env?.GEMINI_MODEL : undefined) ||
  "gemini-2.5-flash-lite";

export const GEMINI_FALLBACK_MODELS: readonly string[] = [
  "gemini-2.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
] as const;

export const MAX_UPLOAD_BYTES = envInt("MAX_UPLOAD_BYTES", 5 * 1024 * 1024); // 5 MB
export const ALLOWED_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

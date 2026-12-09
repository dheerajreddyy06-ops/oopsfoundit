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
 * Stored cleanly in config rather than hardcoded inside matching logic.
 */
export const MATCHING_WEIGHTS = {
  visual: 0.3,
  description: 0.25,
  category: 0.15,
  location: 0.15,
  time: 0.15,
} as const;

export const MATCHING_THRESHOLDS = {
  candidateMin: 0.45,
  highConfidence: 0.75,
  maxCandidatesToEvaluate: 10,
} as const;

export const DEFAULT_GEMINI_MODEL =
  process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_IMAGE_MIMES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

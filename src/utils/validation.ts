import { ALLOWED_IMAGE_MIMES, ITEM_CATEGORIES, MAX_UPLOAD_BYTES } from "@/config/matching";
import type { ItemCategory, PrivateClue } from "@/types";

export function validateImageUpload(
  mimeType: string,
  sizeBytes: number
): { valid: true } | { valid: false; error: string } {
  if (!ALLOWED_IMAGE_MIMES.includes(mimeType as (typeof ALLOWED_IMAGE_MIMES)[number])) {
    return {
      valid: false,
      error: "Unsupported file format. Please upload a JPEG, PNG, or WebP photograph.",
    };
  }
  if (sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    return {
      valid: false,
      error: "Image size must be between 1 byte and 5 MB.",
    };
  }
  return { valid: true };
}

export function sanitizeText(value: unknown, maxLength = 1000): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLength);
}

export function normalizeCategory(value: unknown): ItemCategory {
  if (typeof value === "string") {
    const match = ITEM_CATEGORIES.find(
      (cat) => cat.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) return match;
  }
  return "Other";
}

export function sanitizeClues(rawClues: unknown): PrivateClue[] {
  if (!Array.isArray(rawClues)) return [];
  return rawClues
    .slice(0, 3)
    .map((item) => ({
      promptHint: sanitizeText((item as PrivateClue)?.promptHint, 180),
      expectedDetail: sanitizeText((item as PrivateClue)?.expectedDetail, 240),
    }))
    .filter((clue) => clue.promptHint.length > 0 && clue.expectedDetail.length > 0);
}

export function generateCaseNumber(type: "lost" | "found"): string {
  const prefix = type === "lost" ? "LST" : "FND";
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${rand}`;
}

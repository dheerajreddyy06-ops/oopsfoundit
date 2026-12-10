import { ALLOWED_IMAGE_MIMES, ITEM_CATEGORIES, MAX_UPLOAD_BYTES } from "@/config/matching";
import type { ExtractedAttributes, ItemCategory, PrivateClue } from "@/types";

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

/**
 * Minimizes public PII in report listings by stripping email domains
 * and shortening multi-word names to "First L." format.
 */
export function formatPublicOwnerName(rawNameOrEmail: string): string {
  const cleaned = rawNameOrEmail.trim();
  if (!cleaned) return "Community Member";

  const local = cleaned.includes("@") ? cleaned.split("@")[0] || "" : cleaned;
  const parts = local
    .replace(/[._-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "Community Member";
  if (parts.length === 1) {
    return parts[0].slice(0, 24);
  }
  const first = parts[0].slice(0, 20);
  const lastInitial = parts[parts.length - 1][0]?.toUpperCase() || "";
  return lastInitial ? `${first} ${lastInitial}.` : first;
}

/**
 * Formats a Date in the local timezone as YYYY-MM-DDTHH:mm for <input type="datetime-local">.
 */
export function getLocalDateTimeInputValue(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const year = date.getFullYear();
  const month = pad(date.getMonth() + 1);
  const day = pad(date.getDate());
  const hours = pad(date.getHours());
  const minutes = pad(date.getMinutes());
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Parses a datetime-local string safely and falls back to the current ISO timestamp if invalid.
 */
export function toSafeIsoDate(localDateTimeValue: string): string {
  if (!localDateTimeValue) return new Date().toISOString();
  const parsed = new Date(localDateTimeValue);
  if (Number.isNaN(parsed.getTime())) {
    return new Date().toISOString();
  }
  return parsed.toISOString();
}

const VALID_EXTRACTION_MODES = new Set<ExtractedAttributes["extractionMode"]>([
  "gemini-ai",
  "manual",
  "deterministic-fallback",
]);

/**
 * Clamps extracted visual attributes to match Firestore security rule bounds.
 */
export function sanitizeExtractedAttributes(
  attrs: ExtractedAttributes
): ExtractedAttributes {
  const mode = VALID_EXTRACTION_MODES.has(attrs.extractionMode)
    ? attrs.extractionMode
    : "manual";

  const colors = Array.isArray(attrs.colors)
    ? attrs.colors
        .map((c) => sanitizeText(c, 60))
        .filter(Boolean)
        .slice(0, 15)
    : [];

  const distinguishingMarks = Array.isArray(attrs.distinguishingMarks)
    ? attrs.distinguishingMarks
        .map((m) => sanitizeText(m, 200))
        .filter(Boolean)
        .slice(0, 20)
    : [];

  return {
    colors,
    material: sanitizeText(attrs.material, 200),
    brandOrModel: sanitizeText(attrs.brandOrModel, 200),
    distinguishingMarks,
    summary: sanitizeText(attrs.summary, 1000),
    extractionMode: mode,
  };
}

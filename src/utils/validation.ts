import {
  ALLOWED_IMAGE_MIMES,
  ITEM_CATEGORIES,
  MAX_UPLOAD_BYTES,
} from "@/config/matching";
import { FIELD_LIMITS, MEDIA_POLICY } from "@/config/limits";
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

export function sanitizeText(
  value: unknown,
  maxLength: number = FIELD_LIMITS.defaultSanitizeLength
): string {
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
    .slice(0, FIELD_LIMITS.maxRawCluesScan)
    .map((item) => ({
      promptHint: sanitizeText((item as PrivateClue)?.promptHint, FIELD_LIMITS.clueHint),
      expectedDetail: sanitizeText((item as PrivateClue)?.expectedDetail, FIELD_LIMITS.clueDetail),
    }))
    .filter((clue) => clue.promptHint.length > 0 && clue.expectedDetail.length > 0)
    .slice(0, FIELD_LIMITS.maxClues);
}

export function generateCaseNumber(
  type: "lost" | "found",
  prefixOverride?: "CLM" | "RSP"
): string {
  const prefix = prefixOverride || (type === "lost" ? "LST" : "FND");
  const rand = Math.floor(
    MEDIA_POLICY.caseNumberMin + Math.random() * MEDIA_POLICY.caseNumberSpan
  );
  return `${prefix}-${rand}`;
}

/**
 * Returns true for internal direct-claim ("CLM-*") or direct-found-response ("RSP-*")
 * link records that should appear in Matches/verification rather than duplicating
 * an item in public Lost & Found catalog listings.
 */
export function isDirectResponseReport(report: {
  caseNumber?: string | null;
}): boolean {
  const code = (report.caseNumber || "").trim().toUpperCase();
  return code.startsWith("CLM-") || code.startsWith("RSP-");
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
    .replace(/[._()-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) return "Community Member";
  if (parts.length === 1) {
    return parts[0].slice(0, FIELD_LIMITS.publicNameSingle);
  }
  const first = parts[0].slice(0, FIELD_LIMITS.publicNameFirst);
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

/**
 * Parses an ISO date/timestamp string into epoch milliseconds, returning 0 if invalid.
 */
function parseTimestampMs(value?: string): number {
  if (!value) return 0;
  const ms = new Date(value).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Returns the canonical listing timestamp (createdAt) in epoch milliseconds,
 * falling back to eventDate only when createdAt is absent or invalid.
 */
export function getReportListingTimestampMs(report: {
  createdAt?: string;
  eventDate?: string;
}): number {
  return parseTimestampMs(report.createdAt) || parseTimestampMs(report.eventDate);
}

/**
 * Comparator that sorts Lost & Found reports strictly latest-first by listing
 * time (`createdAt` descending, e.g., 10:30 PM listed before 10:00 PM).
 */
export function compareReportsByLatestListing<
  T extends { createdAt?: string; eventDate?: string; id?: string },
>(a: T, b: T): number {
  const diff = getReportListingTimestampMs(b) - getReportListingTimestampMs(a);
  if (diff !== 0) return diff;
  return (b.id || "").localeCompare(a.id || "");
}

/**
 * Formats an ISO timestamp with explicit date and local time (`Dec 10, 10:30 PM`)
 * so users can verify latest-first listing order at a glance.
 */
export function formatListingTimestamp(
  isoValue?: string,
  fallbackIso?: string
): string {
  const target = (isoValue && parseTimestampMs(isoValue) > 0 ? isoValue : fallbackIso) || "";
  if (!target) return "Recently";
  try {
    const d = new Date(target);
    if (Number.isNaN(d.getTime())) return target;
    return d.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return target;
  }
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
        .map((c) => sanitizeText(c, FIELD_LIMITS.colorItem))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.maxColors)
    : [];

  const distinguishingMarks = Array.isArray(attrs.distinguishingMarks)
    ? attrs.distinguishingMarks
        .map((m) => sanitizeText(m, FIELD_LIMITS.markItem))
        .filter(Boolean)
        .slice(0, FIELD_LIMITS.maxMarks)
    : [];

  return {
    colors,
    material: sanitizeText(attrs.material, FIELD_LIMITS.material),
    brandOrModel: sanitizeText(attrs.brandOrModel, FIELD_LIMITS.brandOrModel),
    distinguishingMarks,
    summary: sanitizeText(attrs.summary, FIELD_LIMITS.summary),
    extractionMode: mode,
  };
}

const LOCAL_MEDIA_URL_RE = /^\/api\/local-media\/[a-zA-Z0-9._-]+$/;
const DATA_IMAGE_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * Validates that an image URL sent to server-side analysis points only to
 * safe inline image payloads, local stored media, or trusted object storage hosts (SSRF guard).
 */
export function isAllowedImageSourceUrl(rawUrl: string): boolean {
  const val = rawUrl.trim();
  if (!val || val.length > MEDIA_POLICY.maxImageUrlLength) return false;
  if (LOCAL_MEDIA_URL_RE.test(val)) return true;
  if (DATA_IMAGE_URL_RE.test(val)) return true;

  try {
    const parsed = new URL(val);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      MEDIA_POLICY.trustedHostSuffixes.some((suffix) => host.endsWith(suffix)) ||
      (MEDIA_POLICY.trustedExactHosts as readonly string[]).includes(host)
    );
  } catch {
    return false;
  }
}

/**
 * Inspects file header magic bytes to reject spoofed non-image uploads.
 */
export function validateImageMagicBytes(
  bytes: Uint8Array,
  mimeType: string
): boolean {
  if (bytes.length < MEDIA_POLICY.minMagicBytesLength) return false;
  if (mimeType === "image/jpeg") {
    return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mimeType === "image/png") {
    return (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mimeType === "image/webp") {
    return (
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

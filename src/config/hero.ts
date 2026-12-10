/**
 * Configuration and copy for the Oops! Found It smoked-glass hero and
 * five-step recovery overview revealed when clicking "How it works ->".
 */

export const GLASS_HERO_CONFIG = {
  maxTiltXDeg: 4.5,
  maxTiltYDeg: 6,
  glowRadiusPx: 280,
  shatterDurationMs: 520,
} as const;

export interface RecoveryTerm {
  term: string;
  description: string;
}

export const RECOVERY_FIVE_TERMS: readonly RecoveryTerm[] = [
  {
    term: "Visual Intake",
    description:
      "Upload a photo or short note; Gemini extracts color, brand, material, and visible marks while keeping sensitive details private.",
  },
  {
    term: "Hybrid Matching",
    description:
      "Every report is scored across five configurable dimensions (visual, description, category, location, and timeline) with clear explanations.",
  },
  {
    term: "Sealed Clues",
    description:
      "Finders attach 1-3 private ownership questions encrypted with AES-256-GCM and isolated from public listings.",
  },
  {
    term: "Advisory Verification",
    description:
      "Claimants answer what they recall; Gemini evaluates approximate matches as advisory guidance only, never auto-approving.",
  },
  {
    term: "Verified Handover",
    description:
      "Only the human finder can confirm ownership to unlock pickup instructions and mark the case recovered.",
  },
] as const;

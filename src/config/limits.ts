/**
 * Centralized, configurable bounds, rate limits, pagination sizes, and
 * cryptographic/verification constants (supports optional environment overrides).
 */

function envInt(key: string, fallback: number): number {
  const raw = process.env[key];
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const FIELD_LIMITS = {
  title: 200,
  description: 3000,
  locationArea: 200,
  locationLandmark: 300,
  colorItem: 60,
  maxColors: 15,
  material: 200,
  brandOrModel: 200,
  markItem: 200,
  maxMarks: 20,
  summary: 1000,
  clueHint: 180,
  clueDetail: 240,
  maxClues: 3,
  handoff: 1000,
  minPasswordLength: 6,
  displayName: 100,
  email: 254,
  mediaUrl: 2048,
} as const;

export const API_PAYLOAD_LIMITS = {
  defaultJsonBytes: 64 * 1024,
  sandboxJsonBytes: 256 * 1024,
  analyzeImageJsonBytes: 7 * 1024 * 1024,
} as const;

export const RATE_LIMITS = {
  upload: { max: envInt("RATE_LIMIT_UPLOAD", 12), windowMs: 60_000 },
  analyzeImage: { max: envInt("RATE_LIMIT_ANALYZE", 12), windowMs: 60_000 },
  match: { max: envInt("RATE_LIMIT_MATCH", 15), windowMs: 60_000 },
  sealClues: { max: envInt("RATE_LIMIT_SEAL", 15), windowMs: 60_000 },
  verifyQuestions: { max: envInt("RATE_LIMIT_QUESTIONS", 15), windowMs: 60_000 },
  verifyEvaluate: { max: envInt("RATE_LIMIT_EVALUATE", 15), windowMs: 60_000 },
  sandbox: { max: envInt("RATE_LIMIT_SANDBOX", 60), windowMs: 60_000 },
  demoAuth: { max: envInt("RATE_LIMIT_DEMO_AUTH", 20), windowMs: 60_000 },
} as const;

export const PAGINATION = {
  explorePageSize: 24,
  searchDebounceMs: 200,
  recentPreviewCount: 3,
} as const;

export const SECURITY_LIMITS = {
  maxVerificationAttempts: envInt("MAX_VERIFICATION_ATTEMPTS", 5),
  pbkdf2Iterations: 100_000,
  scryptKeyBytes: 64,
  scryptSaltBytes: 16,
  matchBatchConcurrency: envInt("MATCH_BATCH_CONCURRENCY", 4),
  geminiPairTimeoutMs: envInt("GEMINI_PAIR_TIMEOUT_MS", 12_000),
} as const;

/**
 * Centralized, configurable bounds, rate limits, pagination sizes, endpoints,
 * and cryptographic/verification constants (supports optional environment overrides).
 */

/**
 * Normalizes environment string values by trimming whitespace, stripping escaped
 * or trailing newline control sequences, and unwrapping accidental outer quotes.
 */
export function cleanEnvValue(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  let cleaned = raw.replace(/\\r|\\n/g, "").trim();
  if (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned || undefined;
}

export function envInt(key: string, fallback: number): number {
  const raw = typeof process !== "undefined" && process.env ? process.env[key] : undefined;
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export function envFloat(key: string, fallback: number, min = 0, max = 1): number {
  const raw = typeof process !== "undefined" && process.env ? process.env[key] : undefined;
  if (!raw) return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max ? parsed : fallback;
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
  maxClues: 5,
  handoff: 1000,
  minPasswordLength: 6,
  displayName: 100,
  email: 254,
  mediaUrl: 2048,
  answerText: 500,
  maxSubmittedAnswers: 10,
  defaultSanitizeLength: 1000,
  publicNameSingle: 24,
  publicNameFirst: 20,
  maxUidLength: 128,
  bearerPrefixLength: 7,
  geminiMaxColors: 4,
  geminiMaxMarks: 5,
  maxRawCluesScan: 15,
  maxDetectedObjects: 6,
  detectedFieldLength: 200,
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
  chat: { max: envInt("RATE_LIMIT_CHAT", 20), windowMs: 60_000 },
} as const;

export const PAGINATION = {
  explorePageSize: envInt("EXPLORE_PAGE_SIZE", 24),
  searchDebounceMs: envInt("SEARCH_DEBOUNCE_MS", 200),
  recentPreviewCount: envInt("RECENT_PREVIEW_COUNT", 3),
  dashboardNotificationPreview: envInt("DASHBOARD_NOTIF_PREVIEW", 4),
  maxSandboxListLimit: envInt("MAX_SANDBOX_LIST_LIMIT", 100),
  firestoreQueryLimit: envInt("FIRESTORE_QUERY_LIMIT", 50),
  maxCandidateIds: envInt("MAX_CANDIDATE_MATCH_IDS", 5),
} as const;

export const SECURITY_LIMITS = {
  maxVerificationAttempts: envInt("MAX_VERIFICATION_ATTEMPTS", 5),
  pbkdf2Iterations: 100_000,
  scryptKeyBytes: 64,
  scryptSaltBytes: 16,
  matchBatchConcurrency: envInt("MATCH_BATCH_CONCURRENCY", 4),
  geminiPairTimeoutMs: envInt("GEMINI_PAIR_TIMEOUT_MS", 12_000),
  mediaFetchTimeoutMs: envInt("MEDIA_FETCH_TIMEOUT_MS", 10_000),
  defaultCertCacheMs: envInt("FIREBASE_CERT_CACHE_MS", 3_600_000),
  jwtClockSkewSec: envInt("JWT_CLOCK_SKEW_SEC", 300),
  minVerificationSecretLength: 32,
  sandboxUidMaxLength: 64,
  maxIpHeaderLength: 64,
  msPerSecond: 1_000,
  msPerHour: 3_600_000,
  hoursPerDay: 24,
  bytesPerKilobyte: 1_024,
  defaultJsonLimitBytes: 65_536,
  rateLimitPruneIntervalMs: 60_000,
  rateLimitPruneCutoffMinMs: 120_000,
  minRetryAfterMs: 1_000,
} as const;

export const EXTERNAL_ENDPOINTS = {
  firebaseCertsUrl:
    cleanEnvValue(typeof process !== "undefined" ? process.env?.FIREBASE_AUTH_CERTS_URL : undefined) ||
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
  firebaseIssuerPrefix:
    cleanEnvValue(typeof process !== "undefined" ? process.env?.FIREBASE_ISSUER_PREFIX : undefined) ||
    "https://securetoken.google.com/",
  firestoreBasePrefix:
    cleanEnvValue(typeof process !== "undefined" ? process.env?.FIRESTORE_BASE_PREFIX : undefined) ||
    "https://firestore.googleapis.com/v1/projects/",
} as const;

export const MEDIA_POLICY = {
  maxImageUrlLength: 10 * 1024 * 1024,
  trustedHostSuffixes: [
    ".public.blob.vercel-storage.com",
    ".blob.vercel-storage.com",
  ] as const,
  trustedExactHosts: [
    "firebasestorage.googleapis.com",
    "storage.googleapis.com",
  ] as const,
  caseNumberMin: 1000,
  caseNumberSpan: 9000,
  casePairCodeMin: 1000,
  casePairCodeSpan: 9000,
  mediaCacheMaxAgeSec: 31_536_000,
  uploadFilenameLength: 60,
  localUploadIdLength: 8,
  minMagicBytesLength: 12,
} as const;

export const API_ENDPOINTS = {
  upload: "/api/upload",
  analyzeImage: "/api/analyze-image",
  sealClues: "/api/seal-clues",
  match: "/api/match",
  verifyQuestions: "/api/verify/questions",
  verifyEvaluate: "/api/verify/evaluate",
  sandbox: "/api/sandbox",
  demoAuth: "/api/demo-auth",
  chat: "/api/chat",
  localMediaPrefix: "/api/local-media/",
} as const;

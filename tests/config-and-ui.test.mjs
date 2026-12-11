import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./ts-loader.mjs";

const {
  buildSampleFoundCaseInput,
  getDemoIdentity,
  getDemoShortDisplayName,
} = await import(srcUrl("src/config/demo.ts"));
const {
  API_PAYLOAD_LIMITS,
  EXTERNAL_ENDPOINTS,
  FIELD_LIMITS,
  MEDIA_POLICY,
  PAGINATION,
  RATE_LIMITS,
  SECURITY_LIMITS,
  envFloat,
  envInt,
} = await import(srcUrl("src/config/limits.ts"));
const {
  ITEM_CATEGORIES,
  MATCHING_THRESHOLDS,
  MATCHING_WEIGHTS,
  SCORING_CONFIG,
} = await import(srcUrl("src/config/matching.ts"));
const { deriveDemoSecret, formatAuthError, parseJsonSafe } = await import(
  srcUrl("src/utils/auth-helpers.ts")
);
const { logApiEvent } = await import(srcUrl("src/utils/logger.ts"));
const { verifyPasswordScrypt } = await import(srcUrl("src/utils/password.ts"));
const { checkRateLimit } = await import(srcUrl("src/utils/rate-limit.ts"));
const { parseStoredTheme, resolveInitialTheme, resolveNextTheme } =
  await import(srcUrl("src/utils/theme.ts"));
const { formatPublicOwnerName } = await import(srcUrl("src/utils/validation.ts"));

test("envInt and envFloat parse valid overrides and safely reject invalid values", () => {
  const intKey = "TEST_OFI_ENV_INT";
  const floatKey = "TEST_OFI_ENV_FLOAT";

  try {
    process.env[intKey] = "42";
    assert.equal(envInt(intKey, 10), 42);
    process.env[intKey] = "-5";
    assert.equal(envInt(intKey, 10), 10);
    process.env[intKey] = "notanumber";
    assert.equal(envInt(intKey, 10), 10);

    process.env[floatKey] = "0.65";
    assert.equal(envFloat(floatKey, 0.5), 0.65);
    process.env[floatKey] = "1.5";
    assert.equal(envFloat(floatKey, 0.5), 0.5);
    process.env[floatKey] = "invalid";
    assert.equal(envFloat(floatKey, 0.5), 0.5);
  } finally {
    delete process.env[intKey];
    delete process.env[floatKey];
  }
});

test("Centralized configuration maintains mathematical invariants and security bounds", () => {
  assert.ok(ITEM_CATEGORIES.includes("Other"));
  assert.ok(MATCHING_THRESHOLDS.candidateMin < MATCHING_THRESHOLDS.highConfidence);

  const weightSum = Object.values(MATCHING_WEIGHTS).reduce((acc, v) => acc + v, 0);
  assert.ok(Math.abs(weightSum - 1) < 1e-9);

  const tokenWeightsSum =
    SCORING_CONFIG.tokenSimilarityJaccardWeight +
    SCORING_CONFIG.tokenSimilarityContainmentWeight;
  assert.ok(Math.abs(tokenWeightsSum - 1) < 1e-9);

  const coverageSum =
    SCORING_CONFIG.fallbackCoverageFloor + SCORING_CONFIG.fallbackCoverageSpan;
  assert.ok(Math.abs(coverageSum - 1) < 1e-9);

  for (let i = 1; i < SCORING_CONFIG.timeBuckets.length; i += 1) {
    assert.ok(
      SCORING_CONFIG.timeBuckets[i].maxDays > SCORING_CONFIG.timeBuckets[i - 1].maxDays
    );
    assert.ok(
      SCORING_CONFIG.timeBuckets[i].score <= SCORING_CONFIG.timeBuckets[i - 1].score
    );
  }

  assert.ok(FIELD_LIMITS.minPasswordLength >= 6);
  assert.ok(API_PAYLOAD_LIMITS.defaultJsonBytes < API_PAYLOAD_LIMITS.analyzeImageJsonBytes);
  assert.ok(SECURITY_LIMITS.minVerificationSecretLength >= 32);
  assert.ok(
    PAGINATION.explorePageSize > 0 &&
      PAGINATION.maxSandboxListLimit >= PAGINATION.explorePageSize
  );
  assert.match(EXTERNAL_ENDPOINTS.firebaseCertsUrl, /^https:\/\//);
  assert.match(EXTERNAL_ENDPOINTS.firestoreBasePrefix, /^https:\/\//);
  assert.ok(MEDIA_POLICY.trustedExactHosts.length >= 2);
  assert.ok(RATE_LIMITS.sandbox.windowMs === 60_000);
});

test("Theme utilities resolve stored preference, system preference, and toggles cleanly", () => {
  assert.equal(parseStoredTheme("dark"), "dark");
  assert.equal(parseStoredTheme("light"), "light");
  assert.equal(parseStoredTheme("bogus"), null);

  assert.equal(resolveInitialTheme("dark", false), "dark");
  assert.equal(resolveInitialTheme(null, true), "dark");
  assert.equal(resolveInitialTheme(undefined, false), "light");

  assert.equal(resolveNextTheme("light"), "dark");
  assert.equal(resolveNextTheme("dark"), "light");
});

test("buildSampleFoundCaseInput constructs complete found case and demo identities match personas", () => {
  const fixedNow = new Date("2026-12-10T12:00:00.000Z");
  const sample = buildSampleFoundCaseInput(fixedNow);
  assert.equal(sample.type, "found");
  assert.equal(sample.category, "Wallets & Bags");
  assert.ok(sample.clues && sample.clues.length >= 2);
  assert.ok(
    sample.handoffInstructions &&
      sample.handoffInstructions.includes("Security Desk")
  );
  assert.equal(sample.eventDate, "2026-12-10T10:00:00.000Z");
  assert.equal(getDemoIdentity("seeker").uid, "demo-seeker-account");
  assert.equal(getDemoIdentity("finder").email, "demo.finder@casefile.local");
});

test("formatAuthError handles all Firebase Auth error codes cleanly", () => {
  assert.match(
    formatAuthError({ code: "auth/invalid-credential" }).message,
    /Incorrect email or password/i
  );
  assert.match(
    formatAuthError({ code: "auth/email-already-in-use" }).message,
    /already exists/i
  );
  assert.match(
    formatAuthError({ code: "auth/unauthorized-domain" }).message,
    /not yet authorized/i
  );
  assert.match(formatAuthError({ code: "auth/invalid-email" }).message, /valid email/i);
  assert.match(formatAuthError({ code: "auth/weak-password" }).message, /at least 6/i);
  assert.match(
    formatAuthError({ code: "auth/popup-closed-by-user" }).message,
    /popup was closed/i
  );
  assert.match(
    formatAuthError({ code: "auth/too-many-requests" }).message,
    /Too many sign-in attempts/i
  );
  assert.match(
    formatAuthError({ code: "auth/operation-not-allowed" }).message,
    /not enabled/i
  );
  assert.equal(formatAuthError(new Error("Custom message")).message, "Custom message");
  assert.match(formatAuthError({ weird: true }).message, /Authentication failed/i);
});

test("parseJsonSafe, deriveDemoSecret, logger, scrypt edge checks, and owner display formatting", async () => {
  const validRes = new Response(JSON.stringify({ ok: true, count: 2 }), { status: 200 });
  const emptyRes = new Response("", { status: 500 });
  const badRes = new Response("<html>500 Error</html>", { status: 500 });
  assert.deepEqual(await parseJsonSafe(validRes), { ok: true, count: 2 });
  assert.deepEqual(await parseJsonSafe(emptyRes), {});
  assert.deepEqual(await parseJsonSafe(badRes), {});

  const s1 = await deriveDemoSecret("abcd1234", "seeker");
  const s2 = await deriveDemoSecret("abcd1234", "seeker");
  const s3 = await deriveDemoSecret("abcd1234", "finder");
  assert.equal(s1.length, 64);
  assert.equal(s1, s2);
  assert.notEqual(s1, s3);

  const origCrypto = globalThis.crypto;
  try {
    Object.defineProperty(globalThis, "crypto", {
      value: undefined,
      configurable: true,
    });
    const fallback = await deriveDemoSecret("feedface", "finder");
    assert.equal(fallback.length, 64);
    assert.match(fallback, /^[0-9a-f]{64}$/);
  } finally {
    Object.defineProperty(globalThis, "crypto", {
      value: origCrypto,
      configurable: true,
    });
  }

  const origInfo = console.info;
  const captured = [];
  console.info = (msg) => captured.push(String(msg));
  try {
    logApiEvent({
      route: "/api/seal-clues",
      requestId: "req-info-1",
      uid: "private-uid-value",
      status: 200,
      latencyMs: 12.7,
      mode: "gemini-ai",
      meta: { clueCount: 2 },
    });
    assert.equal(captured.length, 1);
    const parsed = JSON.parse(captured[0]);
    assert.equal(parsed.status, 200);
    assert.equal(parsed.mode, "gemini-ai");
    assert.equal(parsed.meta.clueCount, 2);
    assert.equal(captured[0].includes("private-uid-value"), false);
  } finally {
    console.info = origInfo;
  }

  assert.equal(verifyPasswordScrypt("pw", "scrypt:1234:deadbeef"), false);
  const res = checkRateLimit(`fresh-${Date.now()}-${Math.random()}`, 5, 1000);
  assert.equal(res.allowed, true);
  assert.equal(res.remaining, 4);

  assert.equal(formatPublicOwnerName("Demo Finder (Maya)"), "Demo M.");
  assert.equal(formatPublicOwnerName("Demo Owner (Alex)"), "Demo A.");
  assert.equal(getDemoShortDisplayName("finder"), "Demo User 1");
  assert.equal(getDemoShortDisplayName("seeker"), "Demo User 2");
});

import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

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
  assert.ok(PAGINATION.explorePageSize > 0 && PAGINATION.maxSandboxListLimit >= PAGINATION.explorePageSize);
  assert.match(EXTERNAL_ENDPOINTS.firebaseCertsUrl, /^https:\/\//);
  assert.match(EXTERNAL_ENDPOINTS.firestoreBasePrefix, /^https:\/\//);
  assert.ok(MEDIA_POLICY.trustedExactHosts.length >= 2);
  assert.ok(RATE_LIMITS.sandbox.windowMs === 60_000);
});

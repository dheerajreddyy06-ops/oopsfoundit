import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { MATCHING_THRESHOLDS, MATCHING_WEIGHTS, SCORING_CONFIG } = await import(
  srcUrl("src/config/matching.ts")
);
const {
  buildFallbackExplanation,
  computeCategoryScore,
  computeDescriptionScore,
  computeDeterministicSubScores,
  computeLocationScore,
  computeTimeScore,
  computeTokenSimilarity,
  computeVisualScore,
  computeWeightedScore,
  evaluateAnswersFallback,
  tokenize,
} = await import(srcUrl("src/utils/scoring.ts"));
const {
  formatPublicOwnerName,
  generateCaseNumber,
  sanitizeText,
  validateImageUpload,
} = await import(srcUrl("src/utils/validation.ts"));

function makeReport(overrides = {}) {
  return {
    id: overrides.id || "rep-1",
    caseNumber: overrides.caseNumber || "LST-2040",
    type: overrides.type || "lost",
    ownerId: overrides.ownerId || "owner-1",
    ownerName: overrides.ownerName || "Taylor R.",
    title: overrides.title || "Matte Black Sony Headphones",
    category: overrides.category || "Electronics",
    description:
      overrides.description ||
      "Wireless over-ear noise cancelling headphones in fabric case",
    imageUrl: null,
    extractedAttributes: {
      colors: ["Black"],
      material: "Plastic",
      brandOrModel: "Sony WH-1000XM5",
      distinguishingMarks: ["Small scratch near hinge"],
      summary: "Black wireless Sony headphones",
      extractionMode: "deterministic-fallback",
      ...(overrides.extractedAttributes || {}),
    },
    eventDate: overrides.eventDate || "2026-12-10T10:00:00.000Z",
    locationArea: overrides.locationArea || "Engineering Library",
    locationLandmark: overrides.locationLandmark || "2nd Floor Quiet Desk",
    status: overrides.status || "active",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
  };
}

test("tokenize strips stop words and short fragments while preserving alphanumeric tokens", () => {
  const tokens = tokenize("The Sony WH-1000XM5 was lost near a desk in Lab 42");
  assert.equal(tokens.includes("the"), false);
  assert.equal(tokens.includes("lost"), false);
  assert.equal(tokens.includes("near"), false);
  assert.equal(tokens.includes("a"), false);
  assert.ok(tokens.includes("sony"));
  assert.ok(tokens.includes("42"));
});

test("computeTokenSimilarity ignores pure stop-word overlap and credits partial root stems >= 4 chars", () => {
  assert.equal(computeTokenSimilarity("lost item near the bench", "found item near a bench"), 1);
  assert.equal(computeTokenSimilarity("lost the my item", "found the item"), 0);
  const partialScore = computeTokenSimilarity("headphones", "headphone case");
  assert.ok(partialScore > 0.4, `Expected partial substring stem hit, got ${partialScore}`);
});

test("computeVisualScore uses SCORING_CONFIG fallback multiplier when visual attributes are missing", () => {
  const emptyAttrs = {
    colors: [],
    material: "",
    brandOrModel: "",
    distinguishingMarks: [],
    summary: "",
    extractionMode: "manual",
  };
  const lost = makeReport({ title: "Silver MacBook Air", extractedAttributes: emptyAttrs });
  const found = makeReport({
    id: "rep-2",
    type: "found",
    title: "Silver MacBook Air",
    extractedAttributes: emptyAttrs,
  });

  const expected = 1 * SCORING_CONFIG.visualMissingFallbackMultiplier;
  assert.equal(computeVisualScore(lost, found), expected);
});

test("computeCategoryScore returns exact, partial Other, and mismatch scores consistently", () => {
  const electronics = makeReport({ category: "Electronics" });
  const other = makeReport({ id: "r2", category: "Other" });
  const keys = makeReport({ id: "r3", category: "Keys" });

  assert.equal(computeCategoryScore(electronics, electronics), 1);
  assert.equal(computeCategoryScore(electronics, other), SCORING_CONFIG.otherCategoryScore);
  assert.equal(computeCategoryScore(other, keys), SCORING_CONFIG.otherCategoryScore);
  assert.equal(computeCategoryScore(electronics, keys), 0);
});

test("computeTimeScore decays monotonically across pre-loss grace and configured time buckets", () => {
  const lost = makeReport({ eventDate: "2026-12-10T12:00:00.000Z" });

  const invalid = makeReport({ eventDate: "not-a-date" });
  assert.equal(computeTimeScore(lost, invalid), SCORING_CONFIG.invalidDateNeutralScore);

  const slightEarly = makeReport({ eventDate: "2026-12-10T06:00:00.000Z" });
  assert.equal(computeTimeScore(lost, slightEarly), 1);

  const threeDaysEarly = makeReport({ eventDate: "2026-12-07T12:00:00.000Z" });
  const threeDaysEarlyScore = computeTimeScore(lost, threeDaysEarly);
  assert.ok(
    threeDaysEarlyScore >= SCORING_CONFIG.preLossFloorScore &&
      threeDaysEarlyScore <= SCORING_CONFIG.preLossBaseScore
  );

  const farEarly = makeReport({ eventDate: "2026-12-01T12:00:00.000Z" });
  assert.equal(computeTimeScore(lost, farEarly), SCORING_CONFIG.timeTailScore);

  const day1 = computeTimeScore(lost, makeReport({ eventDate: "2026-12-11T00:00:00.000Z" }));
  const day3 = computeTimeScore(lost, makeReport({ eventDate: "2026-12-12T12:00:00.000Z" }));
  const day6 = computeTimeScore(lost, makeReport({ eventDate: "2026-12-16T12:00:00.000Z" }));
  const day12 = computeTimeScore(lost, makeReport({ eventDate: "2026-12-22T12:00:00.000Z" }));
  const day25 = computeTimeScore(lost, makeReport({ eventDate: "2027-01-04T12:00:00.000Z" }));
  const day45 = computeTimeScore(lost, makeReport({ eventDate: "2027-01-24T12:00:00.000Z" }));

  assert.ok(day1 >= day3 && day3 >= day6 && day6 >= day12 && day12 >= day25 && day25 >= day45);
  assert.equal(day45, SCORING_CONFIG.timeTailScore);
});

test("computeWeightedScore clamps to [0, 1] and fallback explanation cites high-scoring dimensions", () => {
  const overMax = computeWeightedScore({
    visual: 2,
    description: 2,
    category: 2,
    location: 2,
    time: 2,
  });
  assert.equal(overMax, 1);

  const lost = makeReport();
  const found = makeReport({ id: "f1", type: "found" });
  const sub = computeDeterministicSubScores(lost, found);
  const explanation = buildFallbackExplanation(lost, found, sub);
  assert.match(explanation, /Deterministic Fallback Analysis/i);
  assert.match(explanation, /Electronics/);
  assert.match(explanation, /Engineering Library/);
});

test("evaluateAnswersFallback differentiates likely_owner, uncertain, and unlikely claimants", () => {
  const clues = [
    { promptHint: "Engraved initials inside band", expectedDetail: "Initials D.K. 2024" },
    { promptHint: "Keychain charm attached", expectedDetail: "Red enamel fox charm" },
  ];

  const partialUncertain = evaluateAnswersFallback(clues, ["silver band metal", ""]);
  assert.notEqual(partialUncertain.verdict, "likely_owner");

  const strongOwner = evaluateAnswersFallback(clues, [
    "Initials D.K. 2024 inside the band",
    "Red enamel fox charm on ring",
  ]);
  assert.equal(strongOwner.verdict, "likely_owner");
  assert.ok(strongOwner.score >= MATCHING_THRESHOLDS.candidateMin);
});

test("Validation helpers enforce image limits, case prefixes, and owner name redaction", () => {
  assert.equal(validateImageUpload("image/gif", 1024).valid, false);
  assert.equal(validateImageUpload("image/png", 0).valid, false);
  assert.equal(validateImageUpload("image/webp", 2048).valid, true);

  assert.match(generateCaseNumber("lost"), /^LST-\d{4}$/);
  assert.match(generateCaseNumber("found"), /^FND-\d{4}$/);
  assert.equal(sanitizeText(null), "");
  assert.equal(sanitizeText("  abc  ", 2), "ab");
  assert.equal(formatPublicOwnerName("jordan"), "jordan");
  assert.equal(formatPublicOwnerName("maya-lin"), "maya L.");
});

test("Deterministic scoring maintains constant linear efficiency across 500 pair evaluations", () => {
  const lostItems = Array.from({ length: 50 }, (_, idx) =>
    makeReport({
      id: `l-${idx}`,
      title: `Blue Water Bottle Model ${idx}`,
      description: "Insulated stainless steel hydro flask bottle with dent on base",
      locationArea: "Student Union",
      locationLandmark: "Table 4 near cafe counter",
    })
  );
  const foundItems = Array.from({ length: 10 }, (_, idx) =>
    makeReport({
      id: `f-${idx}`,
      type: "found",
      title: `Insulated Blue Hydro Bottle ${idx}`,
      description: "Steel bottle left near student union cafe table 4",
      locationArea: "Student Union",
      locationLandmark: "Cafe counter",
    })
  );

  const startedAt = performance.now();
  let evaluatedCount = 0;
  for (const lost of lostItems) {
    for (const found of foundItems) {
      const sub = computeDeterministicSubScores(lost, found);
      computeWeightedScore(sub);
      computeDescriptionScore(lost, found);
      computeLocationScore(lost, found);
      evaluatedCount += 1;
    }
  }
  const elapsedMs = performance.now() - startedAt;

  assert.equal(evaluatedCount, 500);
  assert.ok(elapsedMs < 1500, `500 evaluations exceeded efficiency ceiling: ${elapsedMs.toFixed(1)}ms`);
  assert.ok(Math.abs(Object.values(MATCHING_WEIGHTS).reduce((a, b) => a + b, 0) - 1) < 1e-9);
});

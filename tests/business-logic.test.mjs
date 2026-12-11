import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./ts-loader.mjs";

const { buildAttributesForDraft, rankMatchingReports } = await import(
  srcUrl("src/components/chat/chat-helpers.ts")
);
const { cleanEnvValue, FIELD_LIMITS } = await import(srcUrl("src/config/limits.ts"));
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
  compareReportsByLatestListing,
  formatListingTimestamp,
  formatPublicOwnerName,
  generateCaseNumber,
  getLocalDateTimeInputValue,
  isDirectResponseReport,
  normalizeCategory,
  sanitizeClues,
  sanitizeExtractedAttributes,
  sanitizeText,
  toSafeIsoDate,
  validateImageUpload,
} = await import(srcUrl("src/utils/validation.ts"));
const {
  buildAnswerEvaluationPrompt,
  buildImageAnalysisPrompt,
  buildMatchEvaluationPrompt,
  buildQuestionGenerationPrompt,
} = await import(srcUrl("src/services/gemini-prompts.ts"));
const { generateVerificationQuestions } = await import(
  srcUrl("src/services/gemini.ts")
);
const { deriveAnalysisFromDetectedObjects, normalizeDetectedObjects } = await import(
  srcUrl("src/services/image-analysis-mapper.ts")
);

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

function makeSampleReport(index, type = "found") {
  const categories = [
    "Electronics",
    "Wallets & Bags",
    "Keys",
    "Documents & IDs",
    "Clothing",
  ];
  return {
    id: `${type}-${index}`,
    caseNumber: `${type === "lost" ? "LST" : "FND"}-${1000 + index}`,
    type,
    ownerId: `user-${index % 17}`,
    ownerName: `Member ${index}`,
    title:
      index % 5 === 0
        ? "Matte Black Sony WH-1000XM5 Headphones"
        : `Campus Item #${index} Leather Case`,
    category: categories[index % categories.length],
    description:
      "Detailed physical item with zipper pocket, woven strap, and scuff along corner trim.",
    imageUrl: null,
    extractedAttributes: {
      colors: ["Black", "Silver"],
      material: "Matte polymer and brushed aluminum",
      brandOrModel: index % 5 === 0 ? "Sony WH-1000XM5" : "Generic",
      distinguishingMarks: ["Fine diagonal scratch on right cup"],
      summary: "Black over-ear wireless electronics device",
      extractionMode: "deterministic-fallback",
    },
    eventDate: new Date(Date.UTC(2026, 11, 10, 12, index % 12)).toISOString(),
    locationArea: "Engineering Library",
    locationLandmark: `Level ${(index % 4) + 1} Study Bay`,
    status: "active",
    createdAt: "2026-12-10T12:00:00.000Z",
    updatedAt: "2026-12-10T12:00:00.000Z",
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
  assert.equal(
    computeTokenSimilarity("lost item near the bench", "found item near a bench"),
    1
  );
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

test("5-factor scoring ranks true matches above candidateMin and separates non-matches", () => {
  const sum = Object.values(MATCHING_WEIGHTS).reduce((acc, v) => acc + v, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);

  const lost = makeReport({
    type: "lost",
    locationArea: "Central Station",
    locationLandmark: "Room 24 coffee desk",
  });
  const matchingFound = makeReport({
    id: "f1",
    type: "found",
    ownerId: "u2",
    title: "Sony Headphones WH-1000XM5",
    locationArea: "Central Station",
    locationLandmark: "Hall 24 desk",
  });
  const unrelatedFound = makeReport({
    id: "f2",
    type: "found",
    ownerId: "u3",
    title: "Silver Toyota Car Key",
    category: "Keys",
    description: "Metal car key fob with red lanyard",
    extractedAttributes: {
      colors: ["Silver", "Red"],
      material: "Metal",
      brandOrModel: "Toyota",
      distinguishingMarks: [],
      summary: "Silver car key",
      extractionMode: "manual",
    },
    locationArea: "North Parking Garage",
    locationLandmark: "Level 3",
  });

  const goodSubs = computeDeterministicSubScores(lost, matchingFound);
  const badSubs = computeDeterministicSubScores(lost, unrelatedFound);
  const goodScore = computeWeightedScore(goodSubs);
  const badScore = computeWeightedScore(badSubs);

  assert.equal(goodSubs.category, 1);
  assert.ok(goodScore >= MATCHING_THRESHOLDS.candidateMin);
  assert.ok(badScore < MATCHING_THRESHOLDS.candidateMin);
  assert.match(
    buildFallbackExplanation(lost, matchingFound, goodSubs),
    /Human ownership verification is still required/i
  );

  const sameSubs = computeDeterministicSubScores(
    lost,
    makeReport({ type: "found", eventDate: "2026-12-10T14:00:00.000Z" })
  );
  const staleSubs = computeDeterministicSubScores(
    lost,
    makeReport({ type: "found", eventDate: "2026-11-01T10:00:00.000Z" })
  );
  assert.ok(sameSubs.time > staleSubs.time);
});

test("evaluateAnswersFallback scores partial, empty, and strong owner recall cleanly", () => {
  const noClues = evaluateAnswersFallback([], ["anything"]);
  assert.equal(noClues.score, SCORING_CONFIG.fallbackNoCluesScore);
  assert.equal(noClues.verdict, "uncertain");

  const clues = [
    { promptHint: "Engraved initials inside band", expectedDetail: "Initials D.K. 2024" },
    { promptHint: "Keychain charm attached", expectedDetail: "Red enamel fox charm" },
  ];

  const skippedAll = evaluateAnswersFallback(clues, ["(Cannot recall this detail)", "  "]);
  assert.equal(skippedAll.verdict, "unlikely");
  assert.equal(skippedAll.score, SCORING_CONFIG.fallbackNoAnswersScore);

  const partialUncertain = evaluateAnswersFallback(clues, ["silver band metal", ""]);
  assert.notEqual(partialUncertain.verdict, "likely_owner");

  const strongOwner = evaluateAnswersFallback(clues, [
    "Initials D.K. 2024 inside the band",
    "Red enamel fox charm on ring",
  ]);
  assert.equal(strongOwner.verdict, "likely_owner");
  assert.ok(strongOwner.score >= MATCHING_THRESHOLDS.candidateMin);

  const accuratePartial = evaluateAnswersFallback(clues, [
    "Initials D.K. 2024 inside band",
    "(Cannot recall this detail)",
  ]);
  assert.equal(accuratePartial.verdict, "likely_owner");
  assert.ok(accuratePartial.score >= SCORING_CONFIG.fallbackLikelyVerdictMin);
});

test("Validation helpers enforce image limits, FIELD_LIMITS, dates, case prefixes & PII redaction", () => {
  assert.equal(validateImageUpload("image/gif", 1024).valid, false);
  assert.equal(validateImageUpload("image/png", 0).valid, false);
  assert.equal(validateImageUpload("image/webp", 2048).valid, true);

  assert.match(generateCaseNumber("lost"), /^LST-\d{4}$/);
  assert.match(generateCaseNumber("found"), /^FND-\d{4}$/);
  assert.match(generateCaseNumber("lost", "CLM"), /^CLM-\d{4}$/);
  assert.match(generateCaseNumber("found", "RSP"), /^RSP-\d{4}$/);
  assert.equal(isDirectResponseReport({ caseNumber: "CLM-1024" }), true);
  assert.equal(isDirectResponseReport({ caseNumber: "RSP-5120" }), true);
  assert.equal(isDirectResponseReport({ caseNumber: "LST-1024" }), false);
  assert.equal(isDirectResponseReport({ caseNumber: "FND-5120" }), false);
  assert.equal(sanitizeText(null), "");
  assert.equal(sanitizeText("  abc  ", 2), "ab");
  assert.equal(formatPublicOwnerName("jordan"), "jordan");
  assert.equal(formatPublicOwnerName("maya-lin"), "maya L.");

  const clues = sanitizeClues([
    { promptHint: " a ".repeat(150), expectedDetail: "b".repeat(400) },
    { promptHint: "   ", expectedDetail: "ignored blank prompt" },
    { promptHint: "Q2", expectedDetail: "A2" },
    { promptHint: "Q3", expectedDetail: "A3" },
    { promptHint: "Q4", expectedDetail: "A4" },
    { promptHint: "Q5", expectedDetail: "A5" },
    { promptHint: "Q6", expectedDetail: "exceeds maxClues" },
  ]);
  assert.equal(clues.length, FIELD_LIMITS.maxClues);
  assert.ok(clues.length >= 2);
  assert.ok(clues[0].promptHint.length <= FIELD_LIMITS.clueHint);
  assert.ok(clues[0].expectedDetail.length <= FIELD_LIMITS.clueDetail);

  const attrs = sanitizeExtractedAttributes({
    colors: new Array(25).fill("Cobalt Blue"),
    material: "x".repeat(300),
    brandOrModel: "Sony",
    distinguishingMarks: ["  Scratch  ", ""],
    summary: "s".repeat(1500),
    extractionMode: "bogus",
  });
  assert.equal(attrs.colors.length, FIELD_LIMITS.maxColors);
  assert.equal(attrs.material.length, FIELD_LIMITS.material);
  assert.equal(attrs.distinguishingMarks.length, 1);
  assert.equal(attrs.summary.length, FIELD_LIMITS.summary);
  assert.equal(attrs.extractionMode, "manual");

  assert.equal(getLocalDateTimeInputValue(new Date(2026, 11, 10, 9, 5)), "2026-12-10T09:05");
  assert.equal(Number.isNaN(new Date(toSafeIsoDate("2026-12-10T09:05")).getTime()), false);
  assert.equal(Number.isNaN(new Date(toSafeIsoDate("invalid-date")).getTime()), false);
  assert.equal(normalizeCategory("electronics"), "Electronics");
  assert.equal(normalizeCategory("Unknown Category"), "Other");
});

test("Deterministic scoring scales linearly O(n) with constant per-pair efficiency across batches", () => {
  const lost = makeSampleReport(0, "lost");

  function measureBatch(size) {
    const candidates = Array.from({ length: size }, (_, idx) =>
      makeSampleReport(idx + 1, "found")
    );
    const startNs = process.hrtime.bigint();
    let highMatches = 0;
    for (const candidate of candidates) {
      const subScores = computeDeterministicSubScores(lost, candidate);
      const weighted = computeWeightedScore(subScores);
      assert.ok(weighted >= 0 && weighted <= 1);
      if (weighted >= MATCHING_THRESHOLDS.candidateMin) {
        highMatches += 1;
      }
    }
    const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
    return { elapsedMs, perPairMs: elapsedMs / size, highMatches };
  }

  measureBatch(100);
  const small = measureBatch(250);
  const large = measureBatch(1500);

  assert.ok(small.highMatches > 0);
  assert.ok(large.highMatches > small.highMatches);
  assert.ok(
    large.elapsedMs < 350,
    `Expected linear batch runtime < 350ms for 1,500 pairs, observed ${large.elapsedMs.toFixed(2)}ms`
  );
  assert.ok(
    large.perPairMs <= Math.max(0.25, small.perPairMs * 3.5),
    `Expected O(n) constant per-pair time (small=${small.perPairMs.toFixed(4)}ms, large=${large.perPairMs.toFixed(4)}ms)`
  );
  assert.ok(computeDescriptionScore(lost, makeSampleReport(5, "found")) > 0.2);
  assert.equal(computeLocationScore(lost, makeSampleReport(0, "found")), 1);
  assert.ok(computeVisualScore(lost, makeSampleReport(0, "found")) > 0.7);
});

test("Verification question generation never leaks secret answers and Gemini prompt builders preserve roles", async () => {
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const secretClues = [
      { promptHint: "Backplate engraving", expectedDetail: "ZEBRA-9941" },
      { promptHint: "Inside pocket contents", expectedDetail: "crimson transit metro card" },
    ];
    const { questions, mode } = await generateVerificationQuestions(
      secretClues,
      "Black Sony Headphones",
      "Electronics"
    );
    assert.equal(mode, "deterministic-fallback");
    assert.equal(questions.length, 2);

    const joined = questions.join(" ").toLowerCase();
    assert.equal(joined.includes("zebra-9941"), false);
    assert.equal(joined.includes("crimson"), false);
    assert.equal(joined.includes("metro"), false);
  } finally {
    if (prevGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevGeminiKey;
    }
  }

  const lost = makeSampleReport(0, "lost");
  const found = makeSampleReport(5, "found");
  const sub = computeDeterministicSubScores(lost, found);
  assert.match(buildImageAnalysisPrompt(), /object_type/);
  assert.match(buildImageAnalysisPrompt(), /INVALID_IMAGE/);
  assert.match(buildImageAnalysisPrompt(), /\[MATERIAL\]/);
  assert.match(buildMatchEvaluationPrompt(lost, found, sub), /LOST REPORT:/);
  assert.match(
    buildQuestionGenerationPrompt(
      [{ promptHint: "Zipper color", expectedDetail: "teal" }],
      lost.title,
      lost.category
    ),
    /WITHOUT leaking/i
  );
  assert.match(
    buildAnswerEvaluationPrompt(
      [{ promptHint: "Zipper color", expectedDetail: "teal" }],
      ["What color is the inner zipper?"],
      ["teal blue"]
    ),
    /ADVISORY ownership verification/i
  );
});

test("Image analysis specialist normalizes Phone/Apparel/Logo/Other, deduplicates & preserves placeholders without inventing specs", () => {
  const errCheck = normalizeDetectedObjects([
    { error: { code: "INVALID_IMAGE", message: "Corrupted payload" } },
  ]);
  assert.equal(errCheck.validationError?.code, "INVALID_IMAGE");
  assert.equal(errCheck.objects.length, 0);

  const normalized = normalizeDetectedObjects([
    {
      object_type: "Phone",
      identified_name: "Apple iPhone 15 Pro",
      attributes: {
        brand: "Apple",
        model: "iPhone 15 Pro",
        operating_system: "iOS",
      },
    },
    {
      object_type: "Phone",
      identified_name: "Apple iPhone 15 Pro",
      attributes: { brand: "Apple", model: "iPhone 15 Pro" },
    },
    {
      object_type: "Apparel",
      identified_name: "Black Hoodie",
      attributes: {
        type: "Hoodie",
        material: "[MATERIAL]",
        primary_colors: ["Black"],
        brand: "[BRAND]",
        visible_logo: "Small white chest emblem",
      },
    },
    {
      object_type: "Logo",
      identified_name: "[BRAND_OR_PLACEHOLDER]",
      attributes: {
        brand_name: "[BRAND_NAME]",
        logo_type: "symbol",
        visual_description: "Minimal geometric mountain mark",
        dominant_colors: ["White"],
        text: "[VISIBLE_TEXT]",
      },
    },
  ]);

  assert.equal(normalized.validationError, undefined);
  // Duplicate Phone object must be removed
  assert.equal(normalized.objects.length, 3);
  const phone = normalized.objects[0];
  assert.equal(phone.object_type, "Phone");
  assert.equal(phone.attributes.processor, "[PROCESSOR]");
  assert.equal(phone.attributes.storage, "[STORAGE]");
  assert.equal(phone.attributes.screen_size, "[SCREEN_SIZE]");

  const hoodie = normalized.objects[1];
  assert.equal(hoodie.object_type, "Apparel");
  assert.equal(hoodie.attributes.material, "[MATERIAL]");
  assert.equal(hoodie.attributes.brand, "[BRAND]");

  // Firestore projection strips uppercase placeholders so unverified specs aren't searched/indexed as facts
  const mappedPhoneFirst = deriveAnalysisFromDetectedObjects(normalized.objects, "gemini-ai");
  assert.equal(mappedPhoneFirst.suggestedCategory, "Electronics");
  assert.equal(mappedPhoneFirst.suggestedTitle, "Apple iPhone 15 Pro");
  assert.equal(mappedPhoneFirst.attributes.material, "");
  assert.match(mappedPhoneFirst.attributes.brandOrModel, /Apple/);

  const apparelOnly = deriveAnalysisFromDetectedObjects([hoodie], "gemini-ai");
  assert.equal(apparelOnly.suggestedCategory, "Clothing");
  assert.equal(apparelOnly.attributes.brandOrModel, "");
  assert.equal(apparelOnly.attributes.material, "");
  assert.deepEqual(apparelOnly.attributes.colors, ["Black"]);

  // Plural "Headphones" + "Audio Equipment" + SONY Logo maps cleanly to Electronics + "SONY Headphones"
  const headphonesNormalized = normalizeDetectedObjects([
    {
      object_type: "Other",
      identified_name: "Headphones",
      attributes: {
        category: "Audio Equipment",
        description: "Over-ear wireless headphones in black resting on a desk surface.",
        primary_colors: ["black"],
        material: "[MATERIAL]",
        visible_text: "SONY",
      },
    },
    {
      object_type: "Logo",
      identified_name: "SONY",
      attributes: {
        brand_name: "SONY",
        logo_type: "Text",
        visual_description: "Uppercase lettering reading SONY on the headband",
        dominant_colors: ["black"],
        text: "SONY",
      },
    },
  ]);
  const mappedHeadphones = deriveAnalysisFromDetectedObjects(
    headphonesNormalized.objects,
    "gemini-ai"
  );
  assert.equal(mappedHeadphones.suggestedCategory, "Electronics");
  assert.equal(mappedHeadphones.suggestedTitle, "SONY Headphones");
});

test("compareReportsByLatestListing sorts 10:30 PM strictly before 10:00 PM and formats listing timestamp", () => {
  const listed1000Pm = makeReport({
    id: "item-1000pm",
    title: "Listed earlier at 10:00 PM",
    eventDate: "2026-12-10T21:55:00.000Z",
    createdAt: "2026-12-10T22:00:00.000Z",
  });
  listed1000Pm.createdAt = "2026-12-10T22:00:00.000Z";

  const listed1030Pm = makeReport({
    id: "item-1030pm",
    title: "Listed later at 10:30 PM",
    // Even if incident happened earlier (Dec 9), listing timestamp 10:30 PM must rank first
    eventDate: "2026-12-09T16:00:00.000Z",
  });
  listed1030Pm.createdAt = "2026-12-10T22:30:00.000Z";

  const listed1015Pm = makeReport({
    id: "item-1015pm",
    title: "Listed between at 10:15 PM",
  });
  listed1015Pm.createdAt = "2026-12-10T22:15:00.000Z";

  const sorted = [listed1000Pm, listed1015Pm, listed1030Pm].sort(
    compareReportsByLatestListing
  );
  assert.deepEqual(
    sorted.map((r) => r.id),
    ["item-1030pm", "item-1015pm", "item-1000pm"]
  );

  // Tie-breaker deterministic ordering when createdAt timestamps are identical
  const tieA = makeReport({ id: "a-report" });
  const tieB = makeReport({ id: "b-report" });
  tieA.createdAt = "2026-12-10T22:30:00.000Z";
  tieB.createdAt = "2026-12-10T22:30:00.000Z";
  assert.deepEqual(
    [tieA, tieB].sort(compareReportsByLatestListing).map((r) => r.id),
    ["b-report", "a-report"]
  );

  const formatted = formatListingTimestamp("2026-12-10T22:30:00.000Z");
  assert.match(formatted, /(AM|PM)/);
  assert.equal(formatListingTimestamp("not-a-date", ""), "Recently");
  assert.equal(formatListingTimestamp("", ""), "Recently");

  assert.equal(cleanEnvValue('  "gemini-3.5-flash-lite\\n"  '), "gemini-3.5-flash-lite");
  assert.equal(cleanEnvValue("'secret-token'"), "secret-token");
  assert.equal(cleanEnvValue("   "), undefined);
});

test("Chat helpers rank matching reports by opposite type/recency and build draft attributes safely", () => {
  const olderFound = makeReport({
    id: "found-older",
    type: "found",
    title: "Black Sony WH-1000XM5 Headphones",
    locationArea: "Library desk",
  });
  olderFound.createdAt = "2026-12-10T20:00:00.000Z";

  const newerFound = makeReport({
    id: "found-newer",
    type: "found",
    title: "Black Sony Headphones Case",
    locationArea: "Student Hub",
  });
  newerFound.createdAt = "2026-12-10T22:30:00.000Z";

  const lostSame = makeReport({
    id: "lost-same",
    type: "lost",
    title: "Sony Headphones",
  });

  const ranked = rankMatchingReports(
    [olderFound, lostSame, newerFound],
    {
      intent: "lost",
      reply: "Checking matches",
      searchKeywords: "Sony Headphones",
      matchedIds: ["found-newer"],
      mode: "deterministic-fallback",
      extracted: {
        title: "Sony Headphones",
        category: "Electronics",
        description: "Black Sony wireless headphones",
        locationArea: "Library",
        colors: ["Black"],
        missingFields: [],
      },
    },
    "I lost my Sony headphones"
  );

  assert.equal(ranked[0].id, "found-newer");
  assert.ok(ranked.every((r) => r.id !== "found-other"));

  const latestRecover = rankMatchingReports(
    [olderFound, lostSame, newerFound],
    {
      intent: "recover",
      reply: "Recent items",
      searchKeywords: "",
      matchedIds: [],
      mode: "deterministic-fallback",
      extracted: {
        title: "",
        category: "Other",
        description: "",
        locationArea: "",
        colors: [],
        missingFields: [],
      },
    },
    "recover my latest found item"
  );
  assert.deepEqual(
    latestRecover.map((r) => r.id),
    ["found-newer", "found-older"]
  );

  const attrs = buildAttributesForDraft({
    title: "Blue Wallet",
    category: "Wallets & Bags",
    description: "Small blue wallet",
    locationArea: "Hall 4",
    colors: ["Blue", "Navy"],
    missingFields: [],
  });
  assert.deepEqual(attrs.colors, ["Blue", "Navy"]);
  assert.equal(attrs.extractionMode, "manual");
});

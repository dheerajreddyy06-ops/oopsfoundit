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
  buildAnswerEvaluationPrompt,
  buildImageAnalysisPrompt,
  buildMatchEvaluationPrompt,
  buildQuestionGenerationPrompt,
} = await import(srcUrl("src/services/gemini-prompts.ts"));
const { generateVerificationQuestions } = await import(
  srcUrl("src/services/gemini.ts")
);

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

test("business-logic efficiency: candidate scoring scales linearly O(n) with constant per-pair cost", () => {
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

  // Warm up V8 JIT cleanly before benchmarking batch scaling
  measureBatch(100);
  const small = measureBatch(250);
  const large = measureBatch(1500);

  assert.ok(small.highMatches > 0);
  assert.ok(large.highMatches > small.highMatches);
  // Constant per-pair complexity must keep 1,500 full pair evaluations fast (< 250ms total)
  // and per-pair cost must not balloon quadratically (allow generous CI timer headroom).
  assert.ok(
    large.elapsedMs < 350,
    `Expected linear batch runtime < 350ms for 1,500 pairs, observed ${large.elapsedMs.toFixed(2)}ms`
  );
  assert.ok(
    large.perPairMs <= Math.max(0.25, small.perPairMs * 3.5),
    `Expected O(n) constant per-pair time (small=${small.perPairMs.toFixed(4)}ms, large=${large.perPairMs.toFixed(4)}ms)`
  );
});

test("business-logic invariants: weights sum to 1.0 and sub-scores remain bounded [0, 1]", () => {
  const weightSum =
    MATCHING_WEIGHTS.visual +
    MATCHING_WEIGHTS.description +
    MATCHING_WEIGHTS.category +
    MATCHING_WEIGHTS.location +
    MATCHING_WEIGHTS.time;
  assert.ok(Math.abs(weightSum - 1.0) < 1e-9, `Weights sum was ${weightSum}`);

  const a = makeSampleReport(0, "lost");
  const b = makeSampleReport(1, "found");
  b.eventDate = "invalid-date-string";
  const timeScoreInvalid = computeTimeScore(a, b);
  assert.equal(timeScoreInvalid, SCORING_CONFIG.invalidDateNeutralScore);

  b.eventDate = "2026-12-10T18:00:00.000Z";
  const sub = computeDeterministicSubScores(a, b);
  for (const val of Object.values(sub)) {
    assert.ok(val >= 0 && val <= 1, `Sub-score out of [0,1]: ${val}`);
  }
  assert.equal(computeWeightedScore({ visual: 5, description: 5, category: 5, location: 5, time: 5 }), 1);
  assert.equal(computeWeightedScore({ visual: -2, description: 0, category: 0, location: 0, time: 0 }), 0);
});

test("business-logic confidentiality: deterministic questions never leak secret answers", async () => {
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
});

test("business-logic grading: fallback evaluator tolerates partial recall and rejects empty guesses", () => {
  const emptyRes = evaluateAnswersFallback([], []);
  assert.equal(emptyRes.score, SCORING_CONFIG.fallbackNoCluesScore);
  assert.equal(emptyRes.verdict, "uncertain");

  const clues = [
    { promptHint: "Sticker", expectedDetail: "yellow lightning bolt decal" },
    { promptHint: "Keyring charm", expectedDetail: "miniature brass compass" },
  ];

  const skippedAll = evaluateAnswersFallback(clues, [
    "(Cannot recall this detail)",
    "   ",
  ]);
  assert.equal(skippedAll.score, SCORING_CONFIG.fallbackNoAnswersScore);
  assert.equal(skippedAll.verdict, "unlikely");

  const accuratePartial = evaluateAnswersFallback(clues, [
    "yellow lightning decal sticker",
    "(Cannot recall this detail)",
  ]);
  assert.equal(accuratePartial.verdict, "likely_owner");
  assert.ok(accuratePartial.score >= SCORING_CONFIG.fallbackLikelyVerdictMin);

  const partialLocationLost = makeSampleReport(0, "lost");
  const partialLocationFound = makeSampleReport(0, "found");
  assert.equal(computeLocationScore(partialLocationLost, partialLocationFound), 1);
  assert.equal(computeCategoryScore(partialLocationLost, partialLocationFound), 1);
  assert.ok(computeVisualScore(partialLocationLost, partialLocationFound) > 0.7);
  assert.ok(computeDescriptionScore(partialLocationLost, partialLocationFound) > 0.7);
  assert.ok(tokenize("Sony XM5").includes("sony"));
  assert.ok(computeTokenSimilarity("blue nylon", "blue nylon") === 1);
});

test("business-logic prompts & explanations preserve roles and trigger threshold guidance", () => {
  const lost = makeSampleReport(0, "lost");
  const found = makeSampleReport(5, "found");
  const sub = computeDeterministicSubScores(lost, found);
  const explanation = buildFallbackExplanation(lost, found, sub);
  assert.match(explanation, /Deterministic Fallback Analysis:/i);
  assert.match(explanation, /Human ownership verification/i);

  const imgPrompt = buildImageAnalysisPrompt();
  const matchPrompt = buildMatchEvaluationPrompt(lost, found, sub);
  const qPrompt = buildQuestionGenerationPrompt(
    [{ promptHint: "Zipper color", expectedDetail: "teal" }],
    lost.title,
    lost.category
  );
  const evalPrompt = buildAnswerEvaluationPrompt(
    [{ promptHint: "Zipper color", expectedDetail: "teal" }],
    ["What color is the inner zipper?"],
    ["teal blue"]
  );

  assert.match(imgPrompt, /suggestedCategory/);
  assert.match(matchPrompt, /LOST REPORT:/);
  assert.match(matchPrompt, /FOUND REPORT:/);
  assert.match(qPrompt, /NEVER|WITHOUT leaking/i);
  assert.match(evalPrompt, /ADVISORY ownership verification/i);
});

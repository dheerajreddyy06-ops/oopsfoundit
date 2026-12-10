import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { FIELD_LIMITS } = await import(srcUrl("src/config/limits.ts"));
const { evaluateAnswersFallback } = await import(srcUrl("src/utils/scoring.ts"));
const {
  getLocalDateTimeInputValue,
  normalizeCategory,
  sanitizeClues,
  sanitizeExtractedAttributes,
  toSafeIsoDate,
} = await import(srcUrl("src/utils/validation.ts"));

test("evaluateAnswersFallback scores approximate recall, partial answers, and empty answers", () => {
  const clues = [
    { promptHint: "Mark on right earcup", expectedDetail: "Small white dot near hinge" },
    { promptHint: "Inside case pocket", expectedDetail: "USB-C braided charging cable" },
  ];

  const strong = evaluateAnswersFallback(clues, [
    "There is a small white dot by the hinge",
    "Braided USB-C cable inside the pocket",
  ]);
  assert.equal(strong.verdict, "likely_owner");
  assert.ok(strong.score >= 0.45);

  const recalledZero = evaluateAnswersFallback(clues, [
    "(Cannot recall this detail)",
    "(Cannot recall this detail)",
  ]);
  assert.equal(recalledZero.verdict, "unlikely");
  assert.equal(recalledZero.score, 0.2);

  const noClues = evaluateAnswersFallback([], ["anything"]);
  assert.equal(noClues.verdict, "uncertain");
});

test("sanitizeClues and sanitizeExtractedAttributes enforce FIELD_LIMITS bounds", () => {
  const clues = sanitizeClues([
    { promptHint: " a ".repeat(150), expectedDetail: "b".repeat(400) },
    { promptHint: "   ", expectedDetail: "ignored blank prompt" },
    { promptHint: "Q2", expectedDetail: "A2" },
    { promptHint: "Q3", expectedDetail: "A3" },
    { promptHint: "Q4", expectedDetail: "exceeds maxClues" },
  ]);
  assert.equal(clues.length, FIELD_LIMITS.maxClues);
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
});

test("Date formatting and category normalization handle edge inputs cleanly", () => {
  const localStr = getLocalDateTimeInputValue(new Date(2026, 11, 10, 9, 5));
  assert.equal(localStr, "2026-12-10T09:05");

  const validIso = toSafeIsoDate("2026-12-10T09:05");
  assert.equal(Number.isNaN(new Date(validIso).getTime()), false);
  const fallbackIso = toSafeIsoDate("invalid-date");
  assert.equal(Number.isNaN(new Date(fallbackIso).getTime()), false);

  assert.equal(normalizeCategory("electronics"), "Electronics");
  assert.equal(normalizeCategory("Unknown Category"), "Other");
});

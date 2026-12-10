import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { MATCHING_THRESHOLDS, MATCHING_WEIGHTS } = await import(
  srcUrl("src/config/matching.ts")
);
const {
  buildFallbackExplanation,
  computeDeterministicSubScores,
  computeWeightedScore,
} = await import(srcUrl("src/utils/scoring.ts"));

function makeReport(overrides) {
  return {
    id: overrides.id || "r1",
    caseNumber: overrides.caseNumber || "LST-1001",
    type: overrides.type || "lost",
    ownerId: overrides.ownerId || "u1",
    ownerName: "Alex M.",
    title: overrides.title || "Black Sony WH-1000XM5 Headphones",
    category: overrides.category || "Electronics",
    description:
      overrides.description ||
      "Matte black wireless headphones in dark grey hard case",
    imageUrl: null,
    extractedAttributes: {
      colors: ["Black"],
      material: "Matte Plastic",
      brandOrModel: "Sony WH-1000XM5",
      distinguishingMarks: ["Small white dot on right hinge"],
      summary: "Black Sony wireless headphones",
      extractionMode: "gemini-ai",
      ...(overrides.extractedAttributes || {}),
    },
    eventDate: overrides.eventDate || "2026-12-10T10:00:00.000Z",
    locationArea: overrides.locationArea || "Central Station",
    locationLandmark: overrides.locationLandmark || "Room 24 coffee desk",
    status: "active",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
  };
}

test("Configurable matching weights sum cleanly to 1.0", () => {
  const sum = Object.values(MATCHING_WEIGHTS).reduce((acc, v) => acc + v, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test("5-factor scoring ranks true matches above candidateMin and separates non-matches", () => {
  const lost = makeReport({ type: "lost" });
  const matchingFound = makeReport({
    id: "f1",
    type: "found",
    ownerId: "u2",
    title: "Sony Headphones WH-1000XM5",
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

  const explanation = buildFallbackExplanation(lost, matchingFound, goodSubs);
  assert.match(explanation, /Human ownership verification is still required/i);
});

test("Timeline subscore decays when event timestamps are weeks apart", () => {
  const lost = makeReport({ eventDate: "2026-12-10T10:00:00.000Z" });
  const sameDayFound = makeReport({
    type: "found",
    eventDate: "2026-12-10T14:00:00.000Z",
  });
  const staleFound = makeReport({
    type: "found",
    eventDate: "2026-11-01T10:00:00.000Z",
  });

  const sameSubs = computeDeterministicSubScores(lost, sameDayFound);
  const staleSubs = computeDeterministicSubScores(lost, staleFound);
  assert.ok(sameSubs.time > staleSubs.time);
});

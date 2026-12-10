import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";

const rootDir = process.cwd();

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const target = path.join(rootDir, "src", specifier.slice(2));
      const resolved = existsSync(`${target}.ts`)
        ? `${target}.ts`
        : existsSync(path.join(target, "index.ts"))
          ? path.join(target, "index.ts")
          : target;
      return nextResolve(pathToFileURL(resolved).href, context);
    }
    if (
      specifier.startsWith(".") &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(
        new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1")
      );
      const candidate = path.join(parentDir, `${specifier}.ts`);
      if (existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});

const { sealClues, unsealClues } = await import(
  pathToFileURL(path.join(rootDir, "src/utils/crypto.ts")).href
);
const { hashPasswordScrypt, verifyPasswordScrypt } = await import(
  pathToFileURL(path.join(rootDir, "src/utils/password.ts")).href
);
const {
  formatPublicOwnerName,
  isAllowedImageSourceUrl,
  sanitizeExtractedAttributes,
  toSafeIsoDate,
  validateImageMagicBytes,
} = await import(
  pathToFileURL(path.join(rootDir, "src/utils/validation.ts")).href
);
const { checkRateLimit } = await import(
  pathToFileURL(path.join(rootDir, "src/utils/rate-limit.ts")).href
);
const { MATCHING_THRESHOLDS } = await import(
  pathToFileURL(path.join(rootDir, "src/config/matching.ts")).href
);
const {
  computeDeterministicSubScores,
  computeWeightedScore,
  evaluateAnswersFallback,
} = await import(
  pathToFileURL(path.join(rootDir, "src/utils/scoring.ts")).href
);

test("AES-256-GCM clue sealing round-trips and rejects tampered ciphertext", () => {
  const clues = [
    { promptHint: "Sticker on lid", expectedDetail: "Yellow mountain sticker" },
  ];
  const sealed = sealClues(clues);
  assert.equal(sealed.split(".").length, 3);
  assert.deepEqual(unsealClues(sealed), clues);

  const [iv, tag, data] = sealed.split(".");
  const tamperedChar = data[0] === "A" ? "B" : "A";
  const tampered = `${iv}.${tag}.${tamperedChar}${data.slice(1)}`;
  assert.deepEqual(unsealClues(tampered), []);
  assert.deepEqual(unsealClues("not-valid-ciphertext"), []);
});

test("Scrypt password hashing salts uniquely and verifies safely", () => {
  const hash1 = hashPasswordScrypt("S3curePass!");
  const hash2 = hashPasswordScrypt("S3curePass!");
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPasswordScrypt("S3curePass!", hash1), true);
  assert.equal(verifyPasswordScrypt("WrongPass!", hash1), false);
  assert.equal(verifyPasswordScrypt("S3curePass!", "scrypt:bad:format"), false);
  assert.equal(verifyPasswordScrypt("S3curePass!", undefined), false);
});

test("SSRF guard blocks internal/untrusted URLs and allows trusted media sources", () => {
  assert.equal(
    isAllowedImageSourceUrl("http://169.254.169.254/latest/meta-data"),
    false
  );
  assert.equal(isAllowedImageSourceUrl("http://127.0.0.1:3000/secret.jpg"), false);
  assert.equal(isAllowedImageSourceUrl("https://evil.example/img.png"), false);

  assert.equal(isAllowedImageSourceUrl("/api/local-media/item-123.jpg"), true);
  assert.equal(
    isAllowedImageSourceUrl("https://abc.public.blob.vercel-storage.com/a.png"),
    true
  );
  assert.equal(
    isAllowedImageSourceUrl("https://firebasestorage.googleapis.com/v0/b/app/o/img.jpg"),
    true
  );
  assert.equal(
    isAllowedImageSourceUrl("data:image/png;base64,iVBORw0KGgo="),
    true
  );
});

test("Magic-byte validation accepts JPEG/PNG/WebP headers and rejects spoofed files", () => {
  const jpegBytes = Uint8Array.from([
    0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  ]);
  const pngBytes = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
  ]);
  const webpBytes = Uint8Array.from([
    0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
  ]);
  const spoofedHtml = new TextEncoder().encode("<html><script>alert(1)</script></html>");

  assert.equal(validateImageMagicBytes(jpegBytes, "image/jpeg"), true);
  assert.equal(validateImageMagicBytes(pngBytes, "image/png"), true);
  assert.equal(validateImageMagicBytes(webpBytes, "image/webp"), true);
  assert.equal(validateImageMagicBytes(spoofedHtml, "image/png"), false);
  assert.equal(validateImageMagicBytes(pngBytes, "image/jpeg"), false);
});

test("Public owner PII minimization, attribute sanitization, and date safety", () => {
  assert.equal(formatPublicOwnerName("alex.mercer@university.edu"), "alex M.");
  assert.equal(formatPublicOwnerName("  "), "Community Member");

  const sanitized = sanitizeExtractedAttributes({
    colors: new Array(20).fill("Navy Blue"),
    material: "x".repeat(250),
    brandOrModel: "Sony",
    distinguishingMarks: ["  Tiny scratch  ", ""],
    summary: "y".repeat(1200),
    extractionMode: "invalid-mode",
  });
  assert.equal(sanitized.colors.length, 15);
  assert.equal(sanitized.material.length, 200);
  assert.equal(sanitized.distinguishingMarks.length, 1);
  assert.equal(sanitized.summary.length, 1000);
  assert.equal(sanitized.extractionMode, "manual");

  const fallbackIso = toSafeIsoDate("not-a-valid-date");
  assert.equal(Number.isNaN(new Date(fallbackIso).getTime()), false);
});

test("Sliding-window rate limiter enforces maxRequests per window", () => {
  const key = `test-rl-${Date.now()}-${Math.random()}`;
  const r1 = checkRateLimit(key, 2, 60_000);
  const r2 = checkRateLimit(key, 2, 60_000);
  const r3 = checkRateLimit(key, 2, 60_000);

  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds >= 1);
});

test("Hybrid scoring and fallback verification separate matches from non-matches", () => {
  const lost = {
    id: "l1",
    caseNumber: "LST-1001",
    type: "lost",
    ownerId: "u1",
    ownerName: "Alex M.",
    title: "Black Sony WH-1000XM5 Headphones",
    category: "Electronics",
    description: "Matte black wireless headphones left in hard carry case",
    imageUrl: null,
    extractedAttributes: {
      colors: ["Black"],
      material: "Matte Plastic",
      brandOrModel: "Sony WH-1000XM5",
      distinguishingMarks: ["White dot near right hinge"],
      summary: "Black Sony headphones",
      extractionMode: "gemini-ai",
    },
    eventDate: "2026-12-10T10:00:00.000Z",
    locationArea: "Central Library",
    locationLandmark: "Room 24 study desk",
    status: "active",
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:00:00.000Z",
  };

  const matchingFound = {
    ...lost,
    id: "f1",
    caseNumber: "FND-2001",
    type: "found",
    ownerId: "u2",
    title: "Sony Headphones in Black Case",
    locationLandmark: "Room 24 table",
  };

  const unrelatedFound = {
    ...lost,
    id: "f2",
    caseNumber: "FND-2002",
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
  };

  const goodScore = computeWeightedScore(
    computeDeterministicSubScores(lost, matchingFound)
  );
  const badScore = computeWeightedScore(
    computeDeterministicSubScores(lost, unrelatedFound)
  );

  assert.ok(goodScore >= MATCHING_THRESHOLDS.candidateMin);
  assert.ok(badScore < MATCHING_THRESHOLDS.candidateMin);

  const evalGood = evaluateAnswersFallback(
    [{ promptHint: "Mark on right earcup", expectedDetail: "Small white dot near hinge" }],
    ["There is a tiny white dot by the right hinge"]
  );
  assert.equal(evalGood.verdict, "likely_owner");
  assert.ok(evalGood.score >= 0.45);
});

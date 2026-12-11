import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { srcUrl } from "./ts-loader.mjs";

const { NextRequest } = await import("next/server");

// Ensure serverless temp directory storage BEFORE importing local-store/storage modules.
process.env.VERCEL = "1";

const { API_ENDPOINTS, SECURITY_LIMITS } = await import(
  srcUrl("src/config/limits.ts")
);
const {
  createSafeErrorBody,
  generateRequestId,
  isValidSandboxUid,
  validateSameOrigin,
  validateSameOriginRequest,
} = await import(srcUrl("src/utils/api-security.ts"));
const { sealClues, unsealClues } = await import(srcUrl("src/utils/crypto.ts"));
const { hashPasswordScrypt, verifyPasswordScrypt } = await import(
  srcUrl("src/utils/password.ts")
);
const { checkRateLimit, getClientIp, readBoundedJson } = await import(
  srcUrl("src/utils/rate-limit.ts")
);
const {
  formatPublicOwnerName,
  isAllowedImageSourceUrl,
  validateImageMagicBytes,
} = await import(srcUrl("src/utils/validation.ts"));
const { guardApiRoute } = await import(srcUrl("src/services/api-guard.ts"));
const { isServerFirebaseConfigured, verifyRequestCaller } = await import(
  srcUrl("src/services/auth-verify.ts")
);
const {
  decodeFirestoreDoc,
  decodeFirestoreValue,
  fetchAuthoritativeCandidates,
  fetchAuthoritativeMatch,
  fetchAuthoritativeReport,
  fetchCallerExistingMatchPairs,
  fetchSealedCluesForReport,
} = await import(srcUrl("src/services/firestore-server.ts"));
const { readLocalDb, updateLocalDb } = await import(
  srcUrl("src/services/local-store.ts")
);
const { getLocalUploadsDir } = await import(
  srcUrl("src/services/storage.ts")
);
const {
  analyzeItemImage,
  evaluateMatchWithGemini,
  evaluateVerificationAnswers,
  generateVerificationQuestions,
  parseGeminiJson,
} = await import(srcUrl("src/services/gemini.ts"));

const demoAuthRoute = await import(srcUrl("src/app/api/demo-auth/route.ts"));
const sealCluesRoute = await import(srcUrl("src/app/api/seal-clues/route.ts"));
const analyzeImageRoute = await import(srcUrl("src/app/api/analyze-image/route.ts"));
const verifyQuestionsRoute = await import(
  srcUrl("src/app/api/verify/questions/route.ts")
);
const verifyEvaluateRoute = await import(
  srcUrl("src/app/api/verify/evaluate/route.ts")
);
const uploadRoute = await import(srcUrl("src/app/api/upload/route.ts"));
const matchRoute = await import(srcUrl("src/app/api/match/route.ts"));
const localMediaRoute = await import(
  srcUrl("src/app/api/local-media/[filename]/route.ts")
);
const sandboxRoute = await import(srcUrl("src/app/api/sandbox/route.ts"));
const chatRoute = await import(srcUrl("src/app/api/chat/route.ts"));

const VALID_TEST_SECRET =
  "a-very-secure-32-plus-byte-verification-secret-for-tests";

function makeNextRequest(urlPath, { method = "POST", headers = {}, body } = {}) {
  const init = {
    method,
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
      ...headers,
    },
  };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    if (!init.headers["content-type"]) {
      init.headers["content-type"] = "application/json";
    }
  }
  return new NextRequest(`http://localhost:3000${urlPath}`, init);
}

function createSignedRs256Jwt({ header, payload, privateKey }) {
  const encHeader = Buffer.from(JSON.stringify(header)).toString("base64url");
  const encPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signingInput = `${encHeader}.${encPayload}`;
  const signature = crypto
    .sign("RSA-SHA256", Buffer.from(signingInput), privateKey)
    .toString("base64url");
  return `${signingInput}.${signature}`;
}

test("Crypto, Scrypt, SSRF, magic bytes & PII hygiene enforce strict security invariants", () => {
  const clues = [{ promptHint: "Sticker on lid", expectedDetail: "Yellow mountain sticker" }];
  const sealed = sealClues(clues);
  assert.equal(sealed.split(".").length, 3);
  assert.deepEqual(unsealClues(sealed), clues);

  const [iv, tag, data] = sealed.split(".");
  const tamperedChar = data[0] === "A" ? "B" : "A";
  assert.deepEqual(unsealClues(`${iv}.${tag}.${tamperedChar}${data.slice(1)}`), []);
  assert.deepEqual(unsealClues("not-valid-ciphertext"), []);

  const hash1 = hashPasswordScrypt("S3curePass!");
  const hash2 = hashPasswordScrypt("S3curePass!");
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPasswordScrypt("S3curePass!", hash1), true);
  assert.equal(verifyPasswordScrypt("WrongPass!", hash1), false);
  assert.equal(verifyPasswordScrypt("S3curePass!", "scrypt:bad:format"), false);
  assert.equal(verifyPasswordScrypt("S3curePass!", undefined), false);
  assert.throws(() => hashPasswordScrypt("123"), /at least/i);

  assert.equal(isAllowedImageSourceUrl("http://169.254.169.254/latest/meta-data"), false);
  assert.equal(isAllowedImageSourceUrl("http://127.0.0.1:3000/secret.jpg"), false);
  assert.equal(isAllowedImageSourceUrl("https://evil.example/img.png"), false);
  assert.equal(isAllowedImageSourceUrl("http://localhost:3000/img.png"), false);
  assert.equal(isAllowedImageSourceUrl("/api/local-media/item-123.jpg"), true);
  assert.equal(
    isAllowedImageSourceUrl("https://abc.public.blob.vercel-storage.com/a.png"),
    true
  );
  assert.equal(
    isAllowedImageSourceUrl("https://firebasestorage.googleapis.com/v0/b/app/o/img.jpg"),
    true
  );
  assert.equal(isAllowedImageSourceUrl("data:image/png;base64,iVBORw0KGgo="), true);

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

  assert.equal(formatPublicOwnerName("alex.mercer@university.edu"), "alex M.");
  assert.equal(formatPublicOwnerName("  "), "Community Member");
});

test("isValidSandboxUid, validateSameOrigin, sealClues fail-closed, and createSafeErrorBody", () => {
  assert.equal(isValidSandboxUid("demo-finder"), true);
  assert.equal(isValidSandboxUid("user-a1b2c3d4e5f6"), true);
  assert.equal(isValidSandboxUid("../admin"), false);
  assert.equal(isValidSandboxUid("user/escape"), false);
  assert.equal(isValidSandboxUid("user with spaces"), false);
  assert.equal(isValidSandboxUid("ab"), false);
  assert.equal(isValidSandboxUid("x".repeat(65)), false);

  assert.equal(
    validateSameOrigin({
      method: "GET",
      originHeader: "https://evil.example",
      hostHeader: "oops-found-it.app",
    }).ok,
    true
  );

  assert.equal(
    validateSameOrigin({
      method: "POST",
      secFetchSite: "cross-site",
      originHeader: "https://oops-found-it.app",
      hostHeader: "oops-found-it.app",
    }).status,
    403
  );
  assert.equal(
    validateSameOrigin({
      method: "POST",
      originHeader: "null",
      hostHeader: "localhost:3000",
    }).ok,
    false
  );
  assert.equal(
    validateSameOrigin({
      method: "PATCH",
      originHeader: "not-a-valid-url",
      hostHeader: "localhost:3000",
    }).ok,
    false
  );
  assert.equal(
    validateSameOrigin({
      method: "POST",
      originHeader: "https://attacker.test",
      hostHeader: "localhost:3000",
    }).ok,
    false
  );
  assert.equal(
    validateSameOrigin({
      method: "POST",
      originHeader: "https://oops-prod.run.app",
      forwardedHostHeader: "oops-prod.run.app, internal-lb",
      hostHeader: "127.0.0.1:3000",
    }).ok,
    true
  );
  assert.equal(
    validateSameOrigin({ method: "POST", hostHeader: "localhost:3000" }).ok,
    true
  );

  const prevAllowed = process.env.ALLOWED_ORIGINS;
  try {
    process.env.ALLOWED_ORIGINS = "https://partner-frontend.example";
    assert.equal(
      validateSameOrigin({
        method: "POST",
        originHeader: "https://partner-frontend.example",
        hostHeader: "localhost:3000",
      }).ok,
      true
    );
  } finally {
    if (prevAllowed === undefined) delete process.env.ALLOWED_ORIGINS;
    else process.env.ALLOWED_ORIGINS = prevAllowed;
  }

  assert.match(generateRequestId(), /^[0-9a-f-]{36}$/i);

  const req = new Request("http://127.0.0.1:3000/api/match", {
    method: "POST",
    headers: { origin: "http://127.0.0.1:3000", host: "127.0.0.1:3000" },
  });
  assert.equal(validateSameOriginRequest(req).ok, true);

  const reqViaUrlFallback = new Request("http://127.0.0.1:3000/api/match", {
    method: "POST",
    headers: { origin: "http://127.0.0.1:3000" },
  });
  assert.equal(validateSameOriginRequest(reqViaUrlFallback).ok, true);

  const prevNodeEnv = process.env.NODE_ENV;
  const prevSecret = process.env.VERIFICATION_SECRET;
  const prevPhase = process.env.NEXT_PHASE;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.NEXT_PHASE;
    process.env.VERIFICATION_SECRET = "too-short";

    assert.throws(
      () => sealClues([{ promptHint: "Case", expectedDetail: "Navy sticker" }]),
      /VERIFICATION_SECRET/i
    );

    process.env.VERIFICATION_SECRET = VALID_TEST_SECRET;
    const roundTrip = sealClues([{ promptHint: "Case", expectedDetail: "Navy sticker" }]);
    assert.deepEqual(unsealClues(roundTrip), [
      { promptHint: "Case", expectedDetail: "Navy sticker" },
    ]);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevSecret === undefined) delete process.env.VERIFICATION_SECRET;
    else process.env.VERIFICATION_SECRET = prevSecret;
    if (prevPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = prevPhase;
  }

  const origWarn = console.warn;
  const loggedLines = [];
  console.warn = (msg) => loggedLines.push(String(msg));
  try {
    const safe = createSafeErrorBody({
      route: "/api/match",
      requestId: "req-1234",
      uid: "user-secret-uid",
      startedAt: Date.now() - 25,
      errorCode: "db_timeout",
      publicMessage: "Matching evaluation failed. Please retry.",
    });
    assert.equal(safe.status, 500);
    assert.deepEqual(safe.body, {
      error: "Matching evaluation failed. Please retry.",
      requestId: "req-1234",
    });
    assert.equal(loggedLines.length, 1);
    assert.equal(loggedLines[0].includes("user-secret-uid"), false);
    assert.match(loggedLines[0], /"uidHash":"[a-f0-9]{8}"/);
  } finally {
    console.warn = origWarn;
  }
});

test("rate-limit utilities: trusted IP priority, prototype pollution stripping, and byte caps", async () => {
  const ipReq = makeNextRequest(API_ENDPOINTS.demoAuth, {
    headers: {
      "x-vercel-forwarded-for": "203.0.113.10, 10.0.0.1",
      "x-forwarded-for": "198.51.100.99",
    },
  });
  assert.equal(getClientIp(ipReq), "203.0.113.10");

  const dirtyReq = makeNextRequest(API_ENDPOINTS.demoAuth, {
    body: '{"safe":"ok","__proto__":{"polluted":true},"constructor":{"bad":1},"prototype":{"x":2}}',
  });
  const parsed = await readBoundedJson(dirtyReq, 4096);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.data.safe, "ok");
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.data, "__proto__"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.data, "constructor"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(parsed.data, "prototype"), false);
  assert.equal({}.polluted, undefined);

  const oversizedReq = makeNextRequest(API_ENDPOINTS.demoAuth, {
    body: JSON.stringify({ data: "x".repeat(3000) }),
  });
  const bigRes = await readBoundedJson(oversizedReq, 1024);
  assert.equal(bigRes.ok, false);
  assert.equal(bigRes.status, 413);

  const oversizedHeaderReq = makeNextRequest(API_ENDPOINTS.demoAuth, {
    headers: { "content-length": "999999" },
    body: JSON.stringify({ hello: "world" }),
  });
  assert.equal((await readBoundedJson(oversizedHeaderReq, 1024)).status, 413);

  const emptyReq = makeNextRequest(API_ENDPOINTS.demoAuth, { body: "   " });
  const emptyRes = await readBoundedJson(emptyReq, 1024);
  assert.equal(emptyRes.ok, false);
  assert.equal(emptyRes.status, 400);

  const badJsonReq = makeNextRequest(API_ENDPOINTS.demoAuth, { body: "{invalid-json" });
  assert.equal((await readBoundedJson(badJsonReq, 1024)).status, 400);

  const key = `unit-rl-${Date.now()}`;
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000).allowed, true);
  const blocked = checkRateLimit(key, 2, 10_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

test("guardApiRoute enforces CSRF origin, authentication, malformed JSON, rate limits & no-store", async () => {
  const prevProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

  try {
    const crossOriginReq = makeNextRequest(API_ENDPOINTS.sealClues, {
      headers: {
        origin: "https://evil.example",
        "x-vercel-forwarded-for": "198.51.100.20",
      },
      body: {},
    });
    const csrfRes = await guardApiRoute(crossOriginReq, {
      route: API_ENDPOINTS.sealClues,
      ratePrefix: "test-guard-csrf",
      rateLimit: { max: 5, windowMs: 60_000 },
    });
    assert.equal(csrfRes.ok, false);
    assert.equal(csrfRes.response.status, 403);
    assert.match(csrfRes.response.headers.get("cache-control") || "", /no-store/);

    const unauthReq = makeNextRequest(API_ENDPOINTS.sealClues, {
      headers: { "x-vercel-forwarded-for": "198.51.100.21" },
      body: { ok: true },
    });
    const unauthRes = await guardApiRoute(unauthReq, {
      route: API_ENDPOINTS.sealClues,
      ratePrefix: "test-guard-unauth",
      rateLimit: { max: 5, windowMs: 60_000 },
      requireAuth: true,
    });
    assert.equal(unauthRes.ok, false);
    assert.equal(unauthRes.response.status, 401);
    assert.match(unauthRes.response.headers.get("cache-control") || "", /no-store/);

    const malformedReq = makeNextRequest(API_ENDPOINTS.demoAuth, {
      headers: { "x-vercel-forwarded-for": "198.51.100.215" },
      body: "{bad-json",
    });
    const malformedGuard = await guardApiRoute(malformedReq, {
      route: API_ENDPOINTS.demoAuth,
      ratePrefix: "test-guard-json",
      rateLimit: { max: 5, windowMs: 60_000 },
      requireAuth: false,
      maxJsonBytes: 1024,
    });
    assert.equal(malformedGuard.ok, false);
    assert.equal(malformedGuard.response.status, 400);
    assert.match(malformedGuard.response.headers.get("cache-control") || "", /no-store/);

    const rlIp = `198.51.100.22-${Date.now()}`;
    const first = await guardApiRoute(
      makeNextRequest(API_ENDPOINTS.demoAuth, {
        headers: { "x-vercel-forwarded-for": rlIp },
        body: { persona: "finder" },
      }),
      {
        route: API_ENDPOINTS.demoAuth,
        ratePrefix: "test-guard-rl",
        rateLimit: { max: 1, windowMs: 60_000 },
        requireAuth: false,
      }
    );
    assert.equal(first.ok, true);

    const second = await guardApiRoute(
      makeNextRequest(API_ENDPOINTS.demoAuth, {
        headers: { "x-vercel-forwarded-for": rlIp },
        body: { persona: "finder" },
      }),
      {
        route: API_ENDPOINTS.demoAuth,
        ratePrefix: "test-guard-rl",
        rateLimit: { max: 1, windowMs: 60_000 },
        requireAuth: false,
      }
    );
    assert.equal(second.ok, false);
    assert.equal(second.response.status, 429);
    assert.ok(second.response.headers.get("retry-after"));
    assert.match(second.response.headers.get("cache-control") || "", /no-store/);
  } finally {
    if (prevProject !== undefined) {
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = prevProject;
    }
  }
});

test("verifyRequestCaller validates real RSA-SHA256 Firebase JWTs and enforces sandbox demo toggle", async () => {
  const prevProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const prevFirebaseProject = process.env.FIREBASE_PROJECT_ID;
  const prevDemo = process.env.ENABLE_DEMO_ACCOUNTS;
  const origFetch = globalThis.fetch;

  const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
  });
  const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
  const kid = `test-kid-${Date.now()}`;
  const projectId = "oopsfoundit-unit-test";

  try {
    delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    delete process.env.FIREBASE_PROJECT_ID;
    assert.equal(isServerFirebaseConfigured(), false);
    process.env.ENABLE_DEMO_ACCOUNTS = "false";

    const demoCallerBlocked = await verifyRequestCaller(
      makeNextRequest(API_ENDPOINTS.sealClues, {
        headers: { "x-sandbox-uid": "demo-seeker-alex" },
      })
    );
    assert.equal(demoCallerBlocked, null);

    process.env.ENABLE_DEMO_ACCOUNTS = "true";
    const sandboxUser = await verifyRequestCaller(
      makeNextRequest(API_ENDPOINTS.sealClues, {
        headers: { "x-sandbox-uid": "user-real-123" },
      })
    );
    assert.equal(sandboxUser?.uid, "user-real-123");
    assert.equal(sandboxUser?.mode, "sandbox");

    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = projectId;
    assert.equal(isServerFirebaseConfigured(), true);

    globalThis.fetch = async (url) => {
      if (String(url).includes("securetoken")) {
        return new Response(JSON.stringify({ [kid]: publicPem }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "max-age=60" },
        });
      }
      throw new Error(`Unexpected fetch URL in unit test: ${String(url)}`);
    };

    const nowSec = Math.floor(Date.now() / SECURITY_LIMITS.msPerSecond);
    const validJwt = createSignedRs256Jwt({
      header: { alg: "RS256", kid, typ: "JWT" },
      payload: {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "firebase-uid-999",
        email: "finder@example.edu",
        iat: nowSec - 10,
        auth_time: nowSec - 10,
        exp: nowSec + 3600,
      },
      privateKey,
    });

    const verified = await verifyRequestCaller(
      makeNextRequest(API_ENDPOINTS.match, {
        headers: { authorization: `Bearer ${validJwt}` },
      })
    );
    assert.equal(verified?.uid, "firebase-uid-999");
    assert.equal(verified?.mode, "firebase");

    const expiredJwt = createSignedRs256Jwt({
      header: { alg: "RS256", kid, typ: "JWT" },
      payload: {
        aud: projectId,
        iss: `https://securetoken.google.com/${projectId}`,
        sub: "firebase-uid-999",
        iat: nowSec - 7200,
        auth_time: nowSec - 7200,
        exp: nowSec - 60,
      },
      privateKey,
    });
    const rejectedExpired = await verifyRequestCaller(
      makeNextRequest(API_ENDPOINTS.match, {
        headers: { authorization: `Bearer ${expiredJwt}` },
      })
    );
    assert.equal(rejectedExpired, null);
  } finally {
    globalThis.fetch = origFetch;
    if (prevProject === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    else process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = prevProject;
    if (prevFirebaseProject === undefined) delete process.env.FIREBASE_PROJECT_ID;
    else process.env.FIREBASE_PROJECT_ID = prevFirebaseProject;
    if (prevDemo === undefined) delete process.env.ENABLE_DEMO_ACCOUNTS;
    else process.env.ENABLE_DEMO_ACCOUNTS = prevDemo;
  }
});

test("firestore-server decoders and participant-enforced loaders work in sandbox & REST modes", async () => {
  assert.equal(decodeFirestoreValue({ integerValue: "42" }), 42);
  assert.equal(decodeFirestoreValue({ booleanValue: true }), true);
  assert.equal(decodeFirestoreValue({ nullValue: null }), null);
  const decodedDoc = decodeFirestoreDoc({
    name: "projects/p/databases/(default)/documents/reports/rep-abc",
    fields: {
      title: { stringValue: "Silver Watch" },
      attributes: {
        mapValue: {
          fields: {
            colors: { arrayValue: { values: [{ stringValue: "Silver" }] } },
          },
        },
      },
    },
  });
  assert.equal(decodedDoc?.id, "rep-abc");
  assert.equal(decodedDoc?.title, "Silver Watch");
  assert.deepEqual(decodedDoc?.attributes.colors, ["Silver"]);

  const dbFile = path.join(os.tmpdir(), ".local-demo-db.json");
  try {
    await updateLocalDb((db) => {
      db.reports["lost-ut-1"] = {
        id: "lost-ut-1",
        caseNumber: "LST-9100",
        type: "lost",
        ownerId: "owner-ut",
        ownerName: "Owner U.",
        title: "Blue Scarf",
        category: "Clothing",
        description: "Wool scarf",
        imageUrl: null,
        extractedAttributes: {
          colors: ["Blue"],
          material: "Wool",
          brandOrModel: "Unknown",
          distinguishingMarks: [],
          summary: "Blue scarf",
          extractionMode: "manual",
        },
        eventDate: "2026-12-10T10:00:00.000Z",
        locationArea: "Quad",
        locationLandmark: "Bench",
        status: "active",
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      };
      db.reports["found-ut-1"] = {
        ...db.reports["lost-ut-1"],
        id: "found-ut-1",
        caseNumber: "FND-9101",
        type: "found",
        ownerId: "finder-ut",
        ownerName: "Finder U.",
      };
      db.reportSecrets["found-ut-1"] = {
        reportId: "found-ut-1",
        ownerId: "finder-ut",
        sealedClues: "sealed-cipher-blob",
        updatedAt: "2026-12-10T10:00:00.000Z",
      };
      db.matches["match-ut-1"] = {
        id: "match-ut-1",
        casePairCode: "9101",
        lostReportId: "lost-ut-1",
        foundReportId: "found-ut-1",
        lostOwnerId: "owner-ut",
        foundOwnerId: "finder-ut",
        overallScore: 0.85,
        subScores: { visual: 0.9, description: 0.8, category: 1, location: 0.9, time: 1 },
        matchingMode: "deterministic-fallback",
        aiExplanation: "Test match",
        status: "pending_verification",
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      };
    });

    const ownerCaller = { uid: "owner-ut", email: null, isDemo: false, mode: "sandbox" };
    const strangerCaller = {
      uid: "stranger-ut",
      email: null,
      isDemo: false,
      mode: "sandbox",
    };

    assert.equal(
      (await fetchAuthoritativeReport(ownerCaller, "lost-ut-1"))?.title,
      "Blue Scarf"
    );
    assert.equal(await fetchAuthoritativeMatch(strangerCaller, "match-ut-1"), null);
    assert.equal(
      (await fetchAuthoritativeMatch(ownerCaller, "match-ut-1"))?.id,
      "match-ut-1"
    );
    assert.equal(
      (await fetchAuthoritativeCandidates(ownerCaller, "found", ["found-ut-1"])).length,
      1
    );
    const pairs = await fetchCallerExistingMatchPairs(ownerCaller);
    assert.equal(pairs.has("lost-ut-1::found-ut-1"), true);
    assert.equal(
      await fetchSealedCluesForReport(ownerCaller, "found-ut-1"),
      "sealed-cipher-blob"
    );
    const snapshot = await readLocalDb();
    assert.ok(snapshot.reports["lost-ut-1"]);

    const origFetch = globalThis.fetch;
    const prevProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "oopsfoundit-rest-test";
    const fsCaller = {
      uid: "owner-ut",
      email: "owner@example.edu",
      rawToken: "fake-firebase-id-token",
      isDemo: false,
      mode: "firebase",
    };

    try {
      globalThis.fetch = async (url, init) => {
        const sUrl = String(url);
        if (sUrl.includes(":runQuery")) {
          const parsedBody = JSON.parse(String(init?.body || "{}"));
          const collectionId = parsedBody?.structuredQuery?.from?.[0]?.collectionId;
          if (collectionId === "reports") {
            return new Response(
              JSON.stringify([
                {
                  document: {
                    name: "projects/p/databases/(default)/documents/reports/found-ut-1",
                    fields: {
                      type: { stringValue: "found" },
                      status: { stringValue: "active" },
                      ownerId: { stringValue: "finder-ut" },
                    },
                  },
                },
              ]),
              { status: 200 }
            );
          }
          return new Response(
            JSON.stringify([
              {
                document: {
                  name: "projects/p/databases/(default)/documents/matches/match-ut-1",
                  fields: {
                    lostReportId: { stringValue: "lost-ut-1" },
                    foundReportId: { stringValue: "found-ut-1" },
                    lostOwnerId: { stringValue: "owner-ut" },
                    foundOwnerId: { stringValue: "finder-ut" },
                  },
                },
              },
            ]),
            { status: 200 }
          );
        }
        if (sUrl.includes("/documents/reports/found-ut-1")) {
          return new Response(
            JSON.stringify({
              name: "projects/p/databases/(default)/documents/reports/found-ut-1",
              fields: {
                type: { stringValue: "found" },
                status: { stringValue: "active" },
                ownerId: { stringValue: "finder-ut" },
                title: { stringValue: "Blue Scarf" },
              },
            }),
            { status: 200 }
          );
        }
        if (sUrl.includes("/documents/matches/match-ut-1")) {
          return new Response(
            JSON.stringify({
              name: "projects/p/databases/(default)/documents/matches/match-ut-1",
              fields: {
                lostOwnerId: { stringValue: "owner-ut" },
                foundOwnerId: { stringValue: "finder-ut" },
                foundReportId: { stringValue: "found-ut-1" },
              },
            }),
            { status: 200 }
          );
        }
        if (sUrl.includes("/documents/report_secrets/found-ut-1")) {
          return new Response(
            JSON.stringify({
              name: "projects/p/databases/(default)/documents/report_secrets/found-ut-1",
              fields: { sealedClues: { stringValue: "rest-sealed-clues" } },
            }),
            { status: 200 }
          );
        }
        return new Response("{}", { status: 404 });
      };

      const fsReport = await fetchAuthoritativeReport(fsCaller, "found-ut-1");
      assert.equal(fsReport?.title, "Blue Scarf");
      const fsExplicit = await fetchAuthoritativeCandidates(fsCaller, "found", [
        "found-ut-1",
      ]);
      assert.equal(fsExplicit.length, 1);
      const fsQueried = await fetchAuthoritativeCandidates(fsCaller, "found");
      assert.equal(fsQueried.length, 1);
      const fsPairs = await fetchCallerExistingMatchPairs(fsCaller);
      assert.equal(fsPairs.has("lost-ut-1::found-ut-1"), true);
      const fsMatch = await fetchAuthoritativeMatch(fsCaller, "match-ut-1");
      assert.equal(fsMatch?.id, "match-ut-1");
      const fsSecret = await fetchSealedCluesForReport(fsCaller, "found-ut-1");
      assert.equal(fsSecret, "rest-sealed-clues");
    } finally {
      globalThis.fetch = origFetch;
      if (prevProject === undefined) delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
      else process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = prevProject;
    }
  } finally {
    await fs.rm(dbFile, { force: true }).catch(() => {});
  }
});

test("gemini helpers parse fenced JSON safely and run both AI-mocked & deterministic fallbacks", async () => {
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const parsed = parseGeminiJson('```json\n{"ok":true,"score":0.88}\n```');
    assert.deepEqual(parsed, { ok: true, score: 0.88 });
    const preambleParsed = parseGeminiJson('Detected objects:\n[{"object_type":"Phone","identified_name":"Pixel 9"}]');
    assert.equal(Array.isArray(preambleParsed) && preambleParsed[0]?.object_type, "Phone");
    assert.equal(parseGeminiJson("not json"), null);

    const imgFallback = await analyzeItemImage("https://private-untrusted.example/img.png");
    assert.equal(imgFallback.suggestedCategory, "Other");
    assert.equal(imgFallback.attributes.extractionMode, "deterministic-fallback");

    const fakeReport = {
      id: "r1",
      caseNumber: "LST-1001",
      type: "lost",
      ownerId: "u1",
      ownerName: "Alex",
      title: "Leather Wallet",
      category: "Wallets & Bags",
      description: "Brown bifold leather wallet",
      imageUrl: null,
      extractedAttributes: {
        colors: ["Brown"],
        material: "Leather",
        brandOrModel: "Fossil",
        distinguishingMarks: [],
        summary: "Brown leather wallet",
        extractionMode: "manual",
      },
      eventDate: "2026-12-10T10:00:00.000Z",
      locationArea: "Student Union",
      locationLandmark: "Cafe",
      status: "active",
      createdAt: "2026-12-10T10:00:00.000Z",
      updatedAt: "2026-12-10T10:00:00.000Z",
    };

    const matchEval = await evaluateMatchWithGemini(fakeReport, fakeReport, {
      visual: 0.9,
      description: 0.9,
      category: 1,
      location: 1,
      time: 1,
    });
    assert.equal(matchEval.matchingMode, "deterministic-fallback");
    assert.ok(matchEval.confidenceScore >= 0.9);

    const ansEval = await evaluateVerificationAnswers(
      [{ promptHint: "Monogram", expectedDetail: "initials AR" }],
      ["What initials are stamped inside?"],
      ["AR"]
    );
    assert.equal(ansEval.mode, "deterministic-fallback");
    assert.equal(ansEval.verdict, "likely_owner");

    process.env.GEMINI_API_KEY = "unit-test-mock-gemini-key";
    const origFetch = globalThis.fetch;
    try {
      let callIndex = 0;
      const payloads = [
        [
          {
            object_type: "Apparel",
            identified_name: "Navy Nike Hoodie",
            attributes: {
              type: "Hoodie",
              material: "[MATERIAL]",
              primary_colors: ["Navy", "White"],
              brand: "Nike",
              visible_logo: "White embroidered Swoosh on chest",
              pattern: "Solid",
              style_details: "Drawstring hood with kangaroo pocket",
            },
          },
          {
            object_type: "Logo",
            identified_name: "Nike",
            attributes: {
              brand_name: "Nike",
              logo_type: "symbol",
              visual_description: "Curved white check swoosh embroidery",
              dominant_colors: ["White"],
              text: "[VISIBLE_TEXT]",
              tagline: "[TAGLINE]",
            },
          },
        ],
        {
          visualScore: 0.92,
          descriptionScore: 0.88,
          explanation: "Strong visual match between Navy Nike hoodies.",
        },
        {
          questions: ["What two letters are stamped on the interior flap?"],
        },
        {
          score: 0.95,
          verdict: "likely_owner",
          summary: "Claimant matched monogram initials accurately.",
        },
      ];
      globalThis.fetch = async (url) => {
        if (String(url).includes("generativelanguage.googleapis.com")) {
          const item = payloads[Math.min(callIndex++, payloads.length - 1)];
          return new Response(
            JSON.stringify({
              candidates: [{ content: { parts: [{ text: JSON.stringify(item) }] } }],
            }),
            { status: 200, headers: { "content-type": "application/json" } }
          );
        }
        throw new Error(`Unexpected fetch URL: ${String(url)}`);
      };

      const tinyPngDataUrl = `data:image/png;base64,${Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      ]).toString("base64")}`;
      const aiImg = await analyzeItemImage(tinyPngDataUrl, "image/png");
      assert.equal(aiImg.attributes.extractionMode, "gemini-ai");
      assert.equal(aiImg.suggestedCategory, "Clothing");
      assert.equal(aiImg.suggestedTitle, "Navy Nike Hoodie");
      assert.equal(aiImg.attributes.material, "");
      assert.equal(aiImg.detectedObjects.length, 2);
      assert.equal(aiImg.detectedObjects[0].object_type, "Apparel");
      assert.equal(aiImg.detectedObjects[1].object_type, "Logo");

      const aiMatch = await evaluateMatchWithGemini(fakeReport, fakeReport, {
        visual: 0.8,
        description: 0.8,
        category: 1,
        location: 1,
        time: 1,
      });
      assert.equal(aiMatch.matchingMode, "gemini-ai");

      const aiQuestions = await generateVerificationQuestions(
        [{ promptHint: "Monogram", expectedDetail: "initials AR" }],
        "Wallet",
        "Wallets & Bags"
      );
      assert.equal(aiQuestions.mode, "gemini-ai");

      const aiEval = await evaluateVerificationAnswers(
        [{ promptHint: "Monogram", expectedDetail: "initials AR" }],
        aiQuestions.questions,
        ["AR"]
      );
      assert.equal(aiEval.mode, "gemini-ai");
      assert.equal(aiEval.verdict, "likely_owner");
    } finally {
      globalThis.fetch = origFetch;
    }
  } finally {
    if (prevGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = prevGeminiKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  }
});

test("HTTP route handlers enforce auth, validation, magic bytes, SSRF & Cache-Control: no-store across all 9 routes", async () => {
  const prevSecret = process.env.VERIFICATION_SECRET;
  const prevDemo = process.env.ENABLE_DEMO_ACCOUNTS;
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  const prevProject = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  delete process.env.GEMINI_API_KEY;
  delete process.env.BLOB_READ_WRITE_TOKEN;
  const savedPaths = [];
  const dbFile = path.join(os.tmpdir(), ".local-demo-db.json");

  try {
    // 1. /api/demo-auth disabled vs enabled
    process.env.ENABLE_DEMO_ACCOUNTS = "false";
    const demoDisabled = await demoAuthRoute.POST(
      makeNextRequest(API_ENDPOINTS.demoAuth, { body: { persona: "seeker" } })
    );
    assert.equal(demoDisabled.status, 403);
    assert.match(demoDisabled.headers.get("cache-control") || "", /no-store/);

    process.env.ENABLE_DEMO_ACCOUNTS = "true";
    const demoOk = await demoAuthRoute.POST(
      makeNextRequest(API_ENDPOINTS.demoAuth, {
        headers: { "x-vercel-forwarded-for": "198.51.100.31" },
        body: { persona: "finder" },
      })
    );
    assert.equal(demoOk.status, 200);
    assert.match(demoOk.headers.get("cache-control") || "", /no-store/);
    assert.equal(demoOk.headers.get("x-content-type-options"), "nosniff");
    const demoJson = await demoOk.json();
    assert.equal(demoJson.persona, "finder");
    assert.equal(demoJson.mode, "sandbox");

    // 2. /api/seal-clues 503 missing secret in prod -> 400 empty clues -> 200 valid seal
    const prevNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    process.env.VERIFICATION_SECRET = "short";
    try {
      const seal503 = await sealCluesRoute.POST(
        makeNextRequest(API_ENDPOINTS.sealClues, {
          headers: {
            "x-sandbox-uid": "demo-finder-maya",
            "x-vercel-forwarded-for": "198.51.100.32",
          },
          body: { clues: [{ promptHint: "Tag", expectedDetail: "Red tag" }], itemTitle: "Bag" },
        })
      );
      assert.equal(seal503.status, 503);
    } finally {
      process.env.NODE_ENV = prevNodeEnv;
    }

    process.env.VERIFICATION_SECRET = VALID_TEST_SECRET;
    const seal400 = await sealCluesRoute.POST(
      makeNextRequest(API_ENDPOINTS.sealClues, {
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.33",
        },
        body: { clues: [], itemTitle: "Bag" },
      })
    );
    assert.equal(seal400.status, 400);

    const seal200 = await sealCluesRoute.POST(
      makeNextRequest(API_ENDPOINTS.sealClues, {
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.34",
        },
        body: {
          clues: [{ promptHint: "Zipper ribbon", expectedDetail: "orange cord" }],
          itemTitle: "Backpack",
          category: "Wallets & Bags",
        },
      })
    );
    assert.equal(seal200.status, 200);
    assert.match(seal200.headers.get("cache-control") || "", /no-store/);
    const sealData = await seal200.json();
    assert.ok(typeof sealData.sealedClues === "string" && sealData.sealedClues.length > 10);
    assert.equal(sealData.verificationQuestions.length, 1);

    // 3. /api/upload rejects spoofed PNG magic bytes (400 regression check) & stores valid PNG (200)
    const spoofFd = new FormData();
    spoofFd.append(
      "file",
      new File(["<html>fake-png-content</html>"], "spoof.png", { type: "image/png" })
    );
    const uploadSpoofReq = new NextRequest(`http://localhost:3000${API_ENDPOINTS.upload}`, {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "sec-fetch-site": "same-origin",
        "x-sandbox-uid": "demo-finder-maya",
        "x-vercel-forwarded-for": "198.51.100.345",
      },
      body: spoofFd,
    });
    const uploadSpoofRes = await uploadRoute.POST(uploadSpoofReq);
    assert.equal(uploadSpoofRes.status, 400);
    assert.match(uploadSpoofRes.headers.get("cache-control") || "", /no-store/);

    const validFd = new FormData();
    validFd.append(
      "file",
      new File(
        [Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d])],
        "valid.png",
        { type: "image/png" }
      )
    );
    const uploadOkReq = new NextRequest(`http://localhost:3000${API_ENDPOINTS.upload}`, {
      method: "POST",
      headers: {
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "sec-fetch-site": "same-origin",
        "x-sandbox-uid": "demo-finder-maya",
        "x-vercel-forwarded-for": "198.51.100.346",
      },
      body: validFd,
    });
    const uploadOkRes = await uploadRoute.POST(uploadOkReq);
    assert.equal(uploadOkRes.status, 200);
    assert.match(uploadOkRes.headers.get("cache-control") || "", /no-store/);
    const uploadedMeta = await uploadOkRes.json();
    savedPaths.push(path.join(getLocalUploadsDir(), uploadedMeta.pathname));

    // 4. /api/analyze-image rejects missing input, private IP SSRF, and accepts valid data URL
    const analyzeMissing = await analyzeImageRoute.POST(
      makeNextRequest(API_ENDPOINTS.analyzeImage, {
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.349",
        },
        body: {},
      })
    );
    assert.equal(analyzeMissing.status, 400);

    const analyzeSsrf = await analyzeImageRoute.POST(
      makeNextRequest(API_ENDPOINTS.analyzeImage, {
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.35",
        },
        body: { imageUrl: "http://127.0.0.1:8080/internal.png" },
      })
    );
    assert.equal(analyzeSsrf.status, 400);

    const tinyPngB64 = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]).toString("base64");
    const analyze200 = await analyzeImageRoute.POST(
      makeNextRequest(API_ENDPOINTS.analyzeImage, {
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.36",
        },
        body: { base64Data: tinyPngB64, mimeType: "image/png" },
      })
    );
    assert.equal(analyze200.status, 200);
    assert.match(analyze200.headers.get("cache-control") || "", /no-store/);
    const analyze200Json = await analyze200.json();
    assert.equal(analyze200Json.diagnosticCode, "NOT_CONFIGURED");
    assert.match(analyze200Json.fallbackReason || "", /GEMINI_API_KEY/i);

    // Specialist INVALID_IMAGE validation error must yield 400
    process.env.GEMINI_API_KEY = "unit-test-invalid-image-key";
    const origFetchInvalid = globalThis.fetch;
    globalThis.fetch = async (url) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify([
                        {
                          error: {
                            code: "INVALID_IMAGE",
                            message: "The supplied input is not a valid or readable image.",
                          },
                        },
                      ]),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "content-type": "application/json" } }
        );
      }
      throw new Error(`Unexpected URL: ${String(url)}`);
    };
    try {
      const analyzeInvalid = await analyzeImageRoute.POST(
        makeNextRequest(API_ENDPOINTS.analyzeImage, {
          headers: {
            "x-sandbox-uid": "demo-finder-maya",
            "x-vercel-forwarded-for": "198.51.100.365",
          },
          body: { base64Data: tinyPngB64, mimeType: "image/png" },
        })
      );
      assert.equal(analyzeInvalid.status, 400);
      const invJson = await analyzeInvalid.json();
      assert.equal(invJson.code, "INVALID_IMAGE");
    } finally {
      globalThis.fetch = origFetchInvalid;
      delete process.env.GEMINI_API_KEY;
    }

    // 5. /api/local-media/[filename] rejects traversal, SVG, missing files, and serves real PNG
    const traversalRes = await localMediaRoute.GET(
      makeNextRequest("/api/local-media/..%2Fsecret.png", { method: "GET" }),
      { params: Promise.resolve({ filename: "../secret.png" }) }
    );
    assert.equal(traversalRes.status, 400);

    const svgRes = await localMediaRoute.GET(
      makeNextRequest("/api/local-media/vector.svg", { method: "GET" }),
      { params: Promise.resolve({ filename: "vector.svg" }) }
    );
    assert.equal(svgRes.status, 400);

    const mediaOk = await localMediaRoute.GET(
      makeNextRequest(uploadedMeta.url, { method: "GET" }),
      { params: Promise.resolve({ filename: uploadedMeta.pathname }) }
    );
    assert.equal(mediaOk.status, 200);
    assert.equal(mediaOk.headers.get("content-type"), "image/png");
    assert.equal(mediaOk.headers.get("cross-origin-resource-policy"), "same-origin");

    // 6. Seed reports & match -> test /api/match, /api/verify/questions & /api/verify/evaluate
    await updateLocalDb((db) => {
      db.reports["lost-vq-1"] = {
        id: "lost-vq-1",
        caseNumber: "LST-8800",
        type: "lost",
        ownerId: "demo-seeker-alex",
        ownerName: "Alex",
        title: "Orange Backpack",
        category: "Wallets & Bags",
        description: "Backpack lost in studio with orange zipper cord",
        imageUrl: null,
        extractedAttributes: {
          colors: ["Black"],
          material: "Nylon",
          brandOrModel: "Fjallraven",
          distinguishingMarks: [],
          summary: "Black backpack",
          extractionMode: "manual",
        },
        eventDate: "2026-12-10T10:00:00.000Z",
        locationArea: "Studio",
        locationLandmark: "Table",
        status: "active",
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      };
      db.reports["found-vq-1"] = {
        ...db.reports["lost-vq-1"],
        id: "found-vq-1",
        caseNumber: "FND-8801",
        type: "found",
        ownerId: "demo-finder-maya",
        ownerName: "Maya",
        sealedClues: sealData.sealedClues,
        status: "matched",
      };
      db.matches["match-vq-1"] = {
        id: "match-vq-1",
        casePairCode: "8801",
        lostReportId: "lost-vq-1",
        foundReportId: "found-vq-1",
        lostOwnerId: "demo-seeker-alex",
        foundOwnerId: "demo-finder-maya",
        overallScore: 0.9,
        subScores: { visual: 0.9, description: 0.9, category: 1, location: 0.9, time: 1 },
        matchingMode: "deterministic-fallback",
        aiExplanation: "Strong backpack match",
        status: "candidate",
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      };
    });

    const match400 = await matchRoute.POST(
      makeNextRequest(API_ENDPOINTS.match, {
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.371",
        },
        body: {},
      })
    );
    assert.equal(match400.status, 400);

    const match403 = await matchRoute.POST(
      makeNextRequest(API_ENDPOINTS.match, {
        headers: {
          "x-sandbox-uid": "stranger-uid",
          "x-vercel-forwarded-for": "198.51.100.372",
        },
        body: { sourceReportId: "lost-vq-1" },
      })
    );
    assert.equal(match403.status, 403);

    const match200 = await matchRoute.POST(
      makeNextRequest(API_ENDPOINTS.match, {
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.373",
        },
        body: { sourceReportId: "lost-vq-1" },
      })
    );
    assert.equal(match200.status, 200);
    assert.match(match200.headers.get("cache-control") || "", /no-store/);

    const q400 = await verifyQuestionsRoute.POST(
      makeNextRequest(API_ENDPOINTS.verifyQuestions, {
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.37",
        },
        body: {},
      })
    );
    assert.equal(q400.status, 400);

    const q403 = await verifyQuestionsRoute.POST(
      makeNextRequest(API_ENDPOINTS.verifyQuestions, {
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.38",
        },
        body: { matchId: "non-existent-match-id" },
      })
    );
    assert.equal(q403.status, 403);

    const q200 = await verifyQuestionsRoute.POST(
      makeNextRequest(API_ENDPOINTS.verifyQuestions, {
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.381",
        },
        body: { matchId: "match-vq-1" },
      })
    );
    assert.equal(q200.status, 200);
    assert.match(q200.headers.get("cache-control") || "", /no-store/);
    const qJson = await q200.json();
    assert.equal(qJson.questions.length, 1);

    await updateLocalDb((db) => {
      db.reports["found-vq-1"].verificationQuestions = ["Cached clue question?"];
    });
    const qCached = await verifyQuestionsRoute.POST(
      makeNextRequest(API_ENDPOINTS.verifyQuestions, {
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.382",
        },
        body: { matchId: "match-vq-1" },
      })
    );
    assert.equal(qCached.status, 200);
    assert.equal((await qCached.json()).mode, "cached");

    const eval403WrongRole = await verifyEvaluateRoute.POST(
      makeNextRequest(API_ENDPOINTS.verifyEvaluate, {
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.383",
        },
        body: { matchId: "match-vq-1", answers: ["orange cord"] },
      })
    );
    assert.equal(eval403WrongRole.status, 403);

    const eval200 = await verifyEvaluateRoute.POST(
      makeNextRequest(API_ENDPOINTS.verifyEvaluate, {
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.384",
        },
        body: { matchId: "match-vq-1", answers: ["orange cord on zipper"] },
      })
    );
    assert.equal(eval200.status, 200);
    assert.match(eval200.headers.get("cache-control") || "", /no-store/);
    const evalJson = await eval200.json();
    assert.equal(evalJson.advisoryEvaluation.verdict, "likely_owner");
    assert.equal(evalJson.attemptsUsed, 1);

    // 7. /api/sandbox GET public + POST + PATCH + 404 when Firebase configured
    const sbPost = await sandboxRoute.POST(
      makeNextRequest(API_ENDPOINTS.sandbox, {
        method: "POST",
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.391",
        },
        body: { action: "getReportForMatching", reportId: "found-vq-1" },
      })
    );
    assert.equal(sbPost.status, 200);
    assert.match(sbPost.headers.get("cache-control") || "", /no-store/);

    const sbPatchAuth = await sandboxRoute.PATCH(
      makeNextRequest(API_ENDPOINTS.sandbox, {
        method: "PATCH",
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.392",
        },
        body: { action: "markNotificationsRead", notificationIds: [] },
      })
    );
    assert.equal(sbPatchAuth.status, 200);

    const imgForbidden = await sandboxRoute.PATCH(
      makeNextRequest(API_ENDPOINTS.sandbox, {
        method: "PATCH",
        headers: {
          "x-sandbox-uid": "demo-finder-maya",
          "x-vercel-forwarded-for": "198.51.100.393",
        },
        body: {
          action: "updateReportImage",
          reportId: "lost-vq-1",
          imageUrl: "/api/local-media/test.png",
        },
      })
    );
    assert.equal(imgForbidden.status, 403);

    const imgSsrf = await sandboxRoute.PATCH(
      makeNextRequest(API_ENDPOINTS.sandbox, {
        method: "PATCH",
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.394",
        },
        body: {
          action: "updateReportImage",
          reportId: "lost-vq-1",
          imageUrl: "http://169.254.169.254/latest/meta-data",
        },
      })
    );
    assert.equal(imgSsrf.status, 400);

    const imgOk = await sandboxRoute.PATCH(
      makeNextRequest(API_ENDPOINTS.sandbox, {
        method: "PATCH",
        headers: {
          "x-sandbox-uid": "demo-seeker-alex",
          "x-vercel-forwarded-for": "198.51.100.395",
        },
        body: {
          action: "updateReportImage",
          reportId: "lost-vq-1",
          imageUrl: "/api/local-media/lost-only.png",
        },
      })
    );
    assert.equal(imgOk.status, 200);
    const imgOkJson = await imgOk.json();
    assert.equal(imgOkJson.report.imageUrl, "/api/local-media/lost-only.png");

    const sbGet = await sandboxRoute.GET(
      makeNextRequest(API_ENDPOINTS.sandbox, {
        method: "GET",
        headers: { "x-vercel-forwarded-for": "198.51.100.39" },
      })
    );
    assert.equal(sbGet.status, 200);
    assert.match(sbGet.headers.get("cache-control") || "", /no-store/);
    const sbGetJson = await sbGet.json();
    const updatedLost = sbGetJson.reports.find((r) => r.id === "lost-vq-1");
    const untouchedFound = sbGetJson.reports.find((r) => r.id === "found-vq-1");
    assert.equal(updatedLost.imageUrl, "/api/local-media/lost-only.png");
    assert.equal(untouchedFound.imageUrl, null);

    const sbPatchUnauth = await sandboxRoute.PATCH(
      makeNextRequest(API_ENDPOINTS.sandbox, {
        method: "PATCH",
        headers: { "x-vercel-forwarded-for": "198.51.100.40" },
        body: { action: "markRecovered", matchId: "m-1" },
      })
    );
    assert.equal(sbPatchUnauth.status, 401);

    process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = "temp-firebase-active";
    const sbDisabled = await sandboxRoute.GET(
      makeNextRequest(API_ENDPOINTS.sandbox, { method: "GET" })
    );
    assert.equal(sbDisabled.status, 404);
    assert.match(sbDisabled.headers.get("cache-control") || "", /no-store/);
    delete process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  } finally {
    await fs.rm(dbFile, { force: true }).catch(() => {});
    for (const p of savedPaths) {
      await fs.rm(p, { force: true }).catch(() => {});
    }
    if (prevSecret === undefined) delete process.env.VERIFICATION_SECRET;
    else process.env.VERIFICATION_SECRET = prevSecret;
    if (prevDemo === undefined) delete process.env.ENABLE_DEMO_ACCOUNTS;
    else process.env.ENABLE_DEMO_ACCOUNTS = prevDemo;
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
    if (prevProject !== undefined) process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID = prevProject;
    if (prevBlob !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
  }
});

test("/api/chat validates CSRF, image signatures, and returns structured chatbot turns", async () => {
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    const csrfRes = await chatRoute.POST(
      makeNextRequest(API_ENDPOINTS.chat, {
        headers: {
          origin: "https://evil.example",
          "x-vercel-forwarded-for": "198.51.100.71",
        },
        body: { message: "I lost my headphones" },
      })
    );
    assert.equal(csrfRes.status, 403);
    assert.match(csrfRes.headers.get("cache-control") || "", /no-store/);

    const emptyRes = await chatRoute.POST(
      makeNextRequest(API_ENDPOINTS.chat, {
        headers: { "x-vercel-forwarded-for": "198.51.100.72" },
        body: { message: "   " },
      })
    );
    assert.equal(emptyRes.status, 400);
    assert.match(emptyRes.headers.get("cache-control") || "", /no-store/);

    const spoofRes = await chatRoute.POST(
      makeNextRequest(API_ENDPOINTS.chat, {
        headers: { "x-vercel-forwarded-for": "198.51.100.73" },
        body: {
          message: "Check this photo",
          mimeType: "image/png",
          base64Data: Buffer.from("not-really-a-png-header-at-all").toString("base64"),
        },
      })
    );
    assert.equal(spoofRes.status, 400);

    const textOk = await chatRoute.POST(
      makeNextRequest(API_ENDPOINTS.chat, {
        headers: { "x-vercel-forwarded-for": "198.51.100.74" },
        body: {
          message: "I lost my black Sony headphones near Library",
          history: [{ role: "user", text: "Hi" }],
          recentCatalog: [
            {
              id: "rep-1",
              type: "found",
              title: "Black Sony headphones",
              category: "Electronics",
              locationArea: "Library",
            },
          ],
        },
      })
    );
    assert.equal(textOk.status, 200);
    assert.match(textOk.headers.get("cache-control") || "", /no-store/);
    const textJson = await textOk.json();
    assert.equal(textJson.intent, "lost");
    assert.equal(textJson.mode, "deterministic-fallback");
    assert.ok(typeof textJson.reply === "string" && textJson.reply.length > 0);
    assert.equal(textJson.imageAnalysis, null);

    const validPng1x1 =
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";
    const imageOk = await chatRoute.POST(
      makeNextRequest(API_ENDPOINTS.chat, {
        headers: { "x-vercel-forwarded-for": "198.51.100.75" },
        body: {
          mimeType: "image/png",
          base64Data: validPng1x1,
        },
      })
    );
    assert.equal(imageOk.status, 200);
    assert.match(imageOk.headers.get("cache-control") || "", /no-store/);
    const imageJson = await imageOk.json();
    assert.ok(imageJson.imageAnalysis);
    assert.equal(imageJson.imageAnalysis.diagnosticCode, "NOT_CONFIGURED");

    const foundTurn = await chatRoute.POST(
      makeNextRequest(API_ENDPOINTS.chat, {
        headers: { "x-vercel-forwarded-for": "198.51.100.76" },
        body: { message: "I found silver keys at Library counter" },
      })
    );
    assert.equal(foundTurn.status, 200);
    const foundJson = await foundTurn.json();
    assert.equal(foundJson.intent, "found");
    assert.ok(foundJson.extracted.suggestedQuestion.length > 0);

    const recoverTurn = await chatRoute.POST(
      makeNextRequest(API_ENDPOINTS.chat, {
        headers: { "x-vercel-forwarded-for": "198.51.100.77" },
        body: { message: "I want to recover my black headphones" },
      })
    );
    assert.equal(recoverTurn.status, 200);
    const recoverJson = await recoverTurn.json();
    assert.equal(recoverJson.intent, "recover");
  } finally {
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
  }
});

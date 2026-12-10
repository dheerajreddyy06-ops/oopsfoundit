import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const {
  createSafeErrorBody,
  generateRequestId,
  isValidSandboxUid,
  validateSameOrigin,
  validateSameOriginRequest,
} = await import(srcUrl("src/utils/api-security.ts"));
const { sealClues, unsealClues } = await import(srcUrl("src/utils/crypto.ts"));
const { getClientIp, readBoundedJson } = await import(
  srcUrl("src/utils/rate-limit.ts")
);

test("isValidSandboxUid accepts canonical IDs and blocks traversal/control characters", () => {
  assert.equal(isValidSandboxUid("demo-finder"), true);
  assert.equal(isValidSandboxUid("user-a1b2c3d4e5f6"), true);
  assert.equal(isValidSandboxUid("../admin"), false);
  assert.equal(isValidSandboxUid("user/escape"), false);
  assert.equal(isValidSandboxUid("user with spaces"), false);
  assert.equal(isValidSandboxUid("ab"), false);
  assert.equal(isValidSandboxUid("x".repeat(65)), false);
});

test("validateSameOrigin enforces CSRF Origin and Sec-Fetch-Site rules on mutating requests", () => {
  assert.equal(
    validateSameOrigin({
      method: "GET",
      originHeader: "https://evil.example",
      hostHeader: "oops-found-it.app",
    }).ok,
    true
  );

  const crossSite = validateSameOrigin({
    method: "POST",
    secFetchSite: "cross-site",
    originHeader: "https://oops-found-it.app",
    hostHeader: "oops-found-it.app",
  });
  assert.equal(crossSite.ok, false);
  assert.equal(crossSite.status, 403);

  const opaque = validateSameOrigin({
    method: "POST",
    originHeader: "null",
    hostHeader: "localhost:3000",
  });
  assert.equal(opaque.ok, false);

  const malformed = validateSameOrigin({
    method: "PATCH",
    originHeader: "not-a-valid-url",
    hostHeader: "localhost:3000",
  });
  assert.equal(malformed.ok, false);

  const mismatch = validateSameOrigin({
    method: "POST",
    originHeader: "https://attacker.test",
    hostHeader: "localhost:3000",
  });
  assert.equal(mismatch.ok, false);

  const proxiedOk = validateSameOrigin({
    method: "POST",
    originHeader: "https://oops-prod.run.app",
    forwardedHostHeader: "oops-prod.run.app, internal-lb",
    hostHeader: "127.0.0.1:3000",
  });
  assert.equal(proxiedOk.ok, true);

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
    headers: {
      origin: "http://127.0.0.1:3000",
      host: "127.0.0.1:3000",
    },
  });
  assert.equal(validateSameOriginRequest(req).ok, true);

  const reqViaUrlFallback = new Request("http://127.0.0.1:3000/api/match", {
    method: "POST",
    headers: {
      origin: "http://127.0.0.1:3000",
    },
  });
  assert.equal(validateSameOriginRequest(reqViaUrlFallback).ok, true);
});

test("sealClues fails closed in production runtime if VERIFICATION_SECRET is missing or short", () => {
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

    process.env.VERIFICATION_SECRET = "production-grade-secret-key-at-least-32-chars!";
    const sealed = sealClues([{ promptHint: "Case", expectedDetail: "Navy sticker" }]);
    assert.deepEqual(unsealClues(sealed), [
      { promptHint: "Case", expectedDetail: "Navy sticker" },
    ]);
  } finally {
    process.env.NODE_ENV = prevNodeEnv;
    if (prevSecret === undefined) delete process.env.VERIFICATION_SECRET;
    else process.env.VERIFICATION_SECRET = prevSecret;
    if (prevPhase === undefined) delete process.env.NEXT_PHASE;
    else process.env.NEXT_PHASE = prevPhase;
  }
});

test("createSafeErrorBody omits raw exception text and includes traceable requestId", () => {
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

test("readBoundedJson and getClientIp enforce size limits and extract client IP safely", async () => {
  const oversizedHeaderReq = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "content-length": "999999" },
    body: JSON.stringify({ hello: "world" }),
  });
  const headerRejected = await readBoundedJson(oversizedHeaderReq, 1024);
  assert.equal(headerRejected.ok, false);
  assert.equal(headerRejected.status, 413);

  const oversizedBodyReq = new Request("http://localhost/api/test", {
    method: "POST",
    body: JSON.stringify({ pad: "x".repeat(500) }),
  });
  const bodyRejected = await readBoundedJson(oversizedBodyReq, 128);
  assert.equal(bodyRejected.ok, false);
  assert.equal(bodyRejected.status, 413);

  const emptyReq = new Request("http://localhost/api/test", {
    method: "POST",
    body: "   ",
  });
  assert.equal((await readBoundedJson(emptyReq)).status, 400);

  const badJsonReq = new Request("http://localhost/api/test", {
    method: "POST",
    body: "{invalid-json",
  });
  assert.equal((await readBoundedJson(badJsonReq)).status, 400);

  const okReq = new Request("http://localhost/api/test", {
    method: "POST",
    headers: { "x-forwarded-for": "203.0.113.10, 10.0.0.1" },
    body: JSON.stringify({ ok: true }),
  });
  assert.equal(getClientIp(okReq), "203.0.113.10");
  assert.deepEqual(await readBoundedJson(okReq), { ok: true, data: { ok: true } });
});

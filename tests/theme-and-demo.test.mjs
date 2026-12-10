import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { buildSampleFoundCaseInput, getDemoIdentity } = await import(
  srcUrl("src/config/demo.ts")
);
const { deriveDemoSecret, formatAuthError } = await import(
  srcUrl("src/utils/auth-helpers.ts")
);
const { logApiEvent } = await import(srcUrl("src/utils/logger.ts"));
const { verifyPasswordScrypt } = await import(srcUrl("src/utils/password.ts"));
const { checkRateLimit } = await import(srcUrl("src/utils/rate-limit.ts"));
const { getLocalUploadsDir, uploadItemImage } = await import(
  srcUrl("src/services/storage.ts")
);
const { parseStoredTheme, resolveInitialTheme, resolveNextTheme } =
  await import(srcUrl("src/utils/theme.ts"));
const { formatPublicOwnerName } = await import(srcUrl("src/utils/validation.ts"));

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

test("buildSampleFoundCaseInput constructs complete found case with private clues", () => {
  const fixedNow = new Date("2026-12-10T12:00:00.000Z");
  const sample = buildSampleFoundCaseInput(fixedNow);
  assert.equal(sample.type, "found");
  assert.equal(sample.category, "Wallets & Bags");
  assert.ok(sample.clues && sample.clues.length >= 2);
  assert.ok(sample.handoffInstructions && sample.handoffInstructions.includes("Security Desk"));
  assert.equal(sample.eventDate, "2026-12-10T10:00:00.000Z");
  assert.equal(getDemoIdentity("seeker").uid, "demo-seeker-account");
});

test("formatAuthError handles all Firebase Auth error codes cleanly", () => {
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
  assert.match(formatAuthError({ weird: true }).message, /Authentication failed/i);
});

test("deriveDemoSecret supports deterministic non-WebCrypto fallback", async () => {
  const secret1 = await deriveDemoSecret("feedface", "finder");
  assert.equal(secret1.length, 64);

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
});

test("logApiEvent logs structured JSON on 200 status without exposing PII", () => {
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
});

test("verifyPasswordScrypt rejects malformed salt/hash buffers and checkRateLimit allows fresh windows", () => {
  assert.equal(verifyPasswordScrypt("pw", "scrypt:1234:deadbeef"), false);
  const res = checkRateLimit(`fresh-${Date.now()}-${Math.random()}`, 5, 1000);
  assert.equal(res.allowed, true);
  assert.equal(res.remaining, 4);
});

test("uploadItemImage supports JPEG/WebP uploads and rejects invalid sizes cleanly", async () => {
  const prevVercel = process.env.VERCEL;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.VERCEL;
  assert.ok(getLocalUploadsDir().endsWith(".local-uploads"));

  process.env.VERCEL = "1";
  delete process.env.BLOB_READ_WRITE_TOKEN;

  const savedPaths = [];
  try {
    const emptyFile = new File([], "empty.jpg", { type: "image/jpeg" });
    await assert.rejects(() => uploadItemImage(emptyFile), /Image size must/i);

    const jpgBytes = Uint8Array.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const webpBytes = Uint8Array.from([
      0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
    ]);

    const jpgRes = await uploadItemImage(
      new File([jpgBytes], "photo.jpg", { type: "image/jpeg" })
    );
    const webpRes = await uploadItemImage(
      new File([webpBytes], "photo.webp", { type: "image/webp" })
    );

    assert.match(jpgRes.url, /\.jpg$/);
    assert.match(webpRes.url, /\.webp$/);
    savedPaths.push(
      path.join(getLocalUploadsDir(), jpgRes.pathname),
      path.join(getLocalUploadsDir(), webpRes.pathname)
    );
  } finally {
    for (const p of savedPaths) {
      await fs.rm(p, { force: true }).catch(() => {});
    }
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevBlob !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
  }
});

test("formatPublicOwnerName formats Demo persona parenthesized labels cleanly", () => {
  assert.equal(formatPublicOwnerName("Demo Finder (Maya)"), "Demo M.");
  assert.equal(formatPublicOwnerName("Demo Seeker (Alex)"), "Demo A.");
});

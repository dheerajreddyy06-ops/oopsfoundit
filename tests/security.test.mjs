import assert from "node:assert/strict";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { sealClues, unsealClues } = await import(srcUrl("src/utils/crypto.ts"));
const { hashPasswordScrypt, verifyPasswordScrypt } = await import(
  srcUrl("src/utils/password.ts")
);
const {
  formatPublicOwnerName,
  isAllowedImageSourceUrl,
  validateImageMagicBytes,
} = await import(srcUrl("src/utils/validation.ts"));
const { checkRateLimit } = await import(srcUrl("src/utils/rate-limit.ts"));

test("AES-256-GCM sealing round-trips valid clues and rejects tampered or malformed payloads", () => {
  const clues = [
    { promptHint: "Sticker on lid", expectedDetail: "Yellow mountain sticker" },
  ];
  const sealed = sealClues(clues);
  assert.equal(sealed.split(".").length, 3);
  assert.deepEqual(unsealClues(sealed), clues);

  const [iv, tag, data] = sealed.split(".");
  const tamperedChar = data[0] === "A" ? "B" : "A";
  assert.deepEqual(unsealClues(`${iv}.${tag}.${tamperedChar}${data.slice(1)}`), []);
  assert.deepEqual(unsealClues("not-valid-ciphertext"), []);
});

test("Scrypt hashes uniquely with random salt and rejects wrong or malformed hashes", () => {
  const hash1 = hashPasswordScrypt("S3curePass!");
  const hash2 = hashPasswordScrypt("S3curePass!");
  assert.notEqual(hash1, hash2);
  assert.equal(verifyPasswordScrypt("S3curePass!", hash1), true);
  assert.equal(verifyPasswordScrypt("WrongPass!", hash1), false);
  assert.equal(verifyPasswordScrypt("S3curePass!", "scrypt:bad:format"), false);
  assert.equal(verifyPasswordScrypt("S3curePass!", undefined), false);
  assert.throws(() => hashPasswordScrypt("123"), /at least/i);
});

test("SSRF guard rejects internal/untrusted hosts and allows trusted media endpoints", () => {
  assert.equal(
    isAllowedImageSourceUrl("http://169.254.169.254/latest/meta-data"),
    false
  );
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
  assert.equal(
    isAllowedImageSourceUrl("data:image/png;base64,iVBORw0KGgo="),
    true
  );
});

test("Magic-byte validation accepts real JPEG/PNG/WebP headers and blocks spoofed payloads", () => {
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

test("Public owner name minimizes PII and rate limiter enforces window caps", () => {
  assert.equal(formatPublicOwnerName("alex.mercer@university.edu"), "alex M.");
  assert.equal(formatPublicOwnerName("  "), "Community Member");

  const key = `security-test-${Date.now()}-${Math.random()}`;
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  assert.equal(checkRateLimit(key, 2, 60_000).allowed, true);
  const blocked = checkRateLimit(key, 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

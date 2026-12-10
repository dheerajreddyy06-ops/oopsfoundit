import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { srcUrl } from "./helpers/ts-loader.mjs";

const { readLocalDb, updateLocalDb } = await import(
  srcUrl("src/services/local-store.ts")
);
const { getLocalUploadsDir, uploadItemImage } = await import(
  srcUrl("src/services/storage.ts")
);

test("uploadItemImage rejects spoofed file payloads and accepts valid PNG magic bytes", async () => {
  const prevVercel = process.env.VERCEL;
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  process.env.VERCEL = "1";
  delete process.env.BLOB_READ_WRITE_TOKEN;

  let savedFilePath = null;
  try {
    const spoofed = new File(["<html>not-an-image</html>"], "fake.png", {
      type: "image/png",
    });
    await assert.rejects(
      () => uploadItemImage(spoofed),
      /does not match a valid/i
    );

    const pngBytes = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validPng = new File([pngBytes], "valid-item.png", {
      type: "image/png",
    });
    const result = await uploadItemImage(validPng);
    assert.equal(result.storageMode, "local-disk");
    assert.match(result.url, /^\/api\/local-media\/.+\.png$/);

    savedFilePath = path.join(getLocalUploadsDir(), result.pathname);
    const diskBytes = await fs.readFile(savedFilePath);
    assert.equal(diskBytes.length, pngBytes.length);
  } finally {
    if (savedFilePath) {
      await fs.rm(savedFilePath, { force: true }).catch(() => {});
    }
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
    if (prevBlob !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
  }
});

test("updateLocalDb serializes concurrent writes cleanly in serverless temp dir", async () => {
  const prevVercel = process.env.VERCEL;
  process.env.VERCEL = "1";
  const dbFile = path.join(os.tmpdir(), ".local-demo-db.json");

  try {
    await Promise.all([
      updateLocalDb((db) => {
        db.users["test-u1"] = {
          uid: "test-u1",
          displayName: "User 1",
          email: "u1@example.com",
          photoURL: null,
          isDemo: false,
          createdAt: new Date().toISOString(),
        };
      }),
      updateLocalDb((db) => {
        db.users["test-u2"] = {
          uid: "test-u2",
          displayName: "User 2",
          email: "u2@example.com",
          photoURL: null,
          isDemo: false,
          createdAt: new Date().toISOString(),
        };
      }),
    ]);

    const snapshot = await readLocalDb();
    assert.ok(snapshot.users["test-u1"]);
    assert.ok(snapshot.users["test-u2"]);

    // Clean up test entries
    await updateLocalDb((db) => {
      delete db.users["test-u1"];
      delete db.users["test-u2"];
    });
  } finally {
    await fs.rm(dbFile, { force: true }).catch(() => {});
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  }
});

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { srcUrl } from "./ts-loader.mjs";

const prevVercel = process.env.VERCEL;
process.env.VERCEL = "1";

const { SECURITY_LIMITS } = await import(srcUrl("src/config/limits.ts"));
const {
  handleSandboxGet,
  handleSandboxPatchAction,
  handleSandboxPostAction,
} = await import(srcUrl("src/services/sandbox-handlers.ts"));
const { readLocalDb, updateLocalDb } = await import(
  srcUrl("src/services/local-store.ts")
);
const { getLocalUploadsDir, uploadItemImage } = await import(
  srcUrl("src/services/storage.ts")
);

const TEMP_DB_PATH = path.join(os.tmpdir(), ".local-demo-db.json");

async function resetTempDb() {
  await fs.rm(TEMP_DB_PATH, { force: true }).catch(() => {});
}

test("uploadItemImage rejects spoofed file payloads and accepts valid PNG magic bytes", async () => {
  const prevBlob = process.env.BLOB_READ_WRITE_TOKEN;
  delete process.env.BLOB_READ_WRITE_TOKEN;

  let savedFilePath = null;
  try {
    const spoofed = new File(["<html>not-an-image</html>"], "fake.png", {
      type: "image/png",
    });
    await assert.rejects(() => uploadItemImage(spoofed), /does not match a valid/i);

    const pngBytes = Uint8Array.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const validPng = new File([pngBytes], "valid-item.png", { type: "image/png" });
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
    if (prevBlob !== undefined) process.env.BLOB_READ_WRITE_TOKEN = prevBlob;
  }
});

test("updateLocalDb serializes concurrent writes cleanly in serverless temp dir", async () => {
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

    await updateLocalDb((db) => {
      delete db.users["test-u1"];
      delete db.users["test-u2"];
    });
  } finally {
    await resetTempDb();
  }
});

test("Sandbox lifecycle: registration, sign-in, report privacy, matching, verification cap & recovery", async (t) => {
  await resetTempDb();

  t.after(async () => {
    await resetTempDb();
    if (prevVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prevVercel;
  });

  // 1. Register & duplicate conflict
  const badReg = await handleSandboxPostAction({
    body: { action: "sandboxRegister", email: "bad", password: "12" },
    caller: null,
    requestId: "r-1",
    startedAt: Date.now(),
  });
  assert.equal(badReg.status, 400);

  const reg = await handleSandboxPostAction({
    body: {
      action: "sandboxRegister",
      email: "owner@example.com",
      password: "Password123!",
      displayName: "Alex Owner",
    },
    caller: null,
    requestId: "r-2",
    startedAt: Date.now(),
  });
  assert.equal(reg.status, 200);
  const ownerUid = reg.body.user.uid;

  const dupReg = await handleSandboxPostAction({
    body: {
      action: "sandboxRegister",
      email: "owner@example.com",
      password: "Password123!",
    },
    caller: null,
    requestId: "r-3",
    startedAt: Date.now(),
  });
  assert.equal(dupReg.status, 409);

  // 2. Sign-in valid & wrong password
  const badSignIn = await handleSandboxPostAction({
    body: {
      action: "sandboxSignIn",
      email: "owner@example.com",
      password: "WrongPassword!",
    },
    caller: null,
    requestId: "r-4",
    startedAt: Date.now(),
  });
  assert.equal(badSignIn.status, 401);

  const okSignIn = await handleSandboxPostAction({
    body: {
      action: "sandboxSignIn",
      email: "owner@example.com",
      password: "Password123!",
    },
    caller: null,
    requestId: "r-5",
    startedAt: Date.now(),
  });
  assert.equal(okSignIn.status, 200);
  assert.equal(okSignIn.body.user.uid, ownerUid);

  const ownerCaller = {
    uid: ownerUid,
    email: "owner@example.com",
    name: "Alex Owner",
    mode: "sandbox",
  };
  const finderCaller = {
    uid: "finder-uid-1",
    email: "finder@example.com",
    name: "Maya Finder",
    mode: "sandbox",
  };

  // 3. Create Found & Lost reports + check stripped sealedClues on public GET
  const foundRes = await handleSandboxPostAction({
    body: {
      action: "createReport",
      report: {
        id: "found-1",
        caseNumber: "FND-1001",
        type: "found",
        ownerId: finderCaller.uid,
        ownerName: "Maya F.",
        title: "Silver Seiko Watch",
        category: "Jewelry & Accessories",
        description: "Found near north cafe",
        imageUrl: null,
        extractedAttributes: {
          colors: ["Silver"],
          material: "Steel",
          brandOrModel: "Seiko",
          distinguishingMarks: [],
          summary: "Silver Seiko watch",
          extractionMode: "manual",
        },
        sealedClues: "iv.tag.secret",
        eventDate: "2026-12-10T09:00:00.000Z",
        locationArea: "North Cafe",
        locationLandmark: "Counter",
        status: "active",
        createdAt: "2026-12-10T09:00:00.000Z",
        updatedAt: "2026-12-10T09:00:00.000Z",
      },
      sealedClues: "iv.tag.secret",
      privateData: {
        ownerId: finderCaller.uid,
        clues: [{ promptHint: "Back engraving", expectedDetail: "R.S. 2022" }],
        handoffInstructions: "Security desk locker 4",
        updatedAt: "2026-12-10T09:00:00.000Z",
      },
    },
    caller: finderCaller,
    requestId: "r-6",
    startedAt: Date.now(),
  });
  assert.equal(foundRes.status, 200);

  const lostRes = await handleSandboxPostAction({
    body: {
      action: "createReport",
      report: {
        id: "lost-1",
        caseNumber: "LST-1002",
        type: "lost",
        ownerId: ownerCaller.uid,
        ownerName: "Alex O.",
        title: "Seiko Wristwatch",
        category: "Jewelry & Accessories",
        description: "Lost at north cafe counter",
        imageUrl: null,
        extractedAttributes: {
          colors: ["Silver"],
          material: "Steel",
          brandOrModel: "Seiko",
          distinguishingMarks: [],
          summary: "Silver Seiko wristwatch",
          extractionMode: "manual",
        },
        eventDate: "2026-12-10T08:30:00.000Z",
        locationArea: "North Cafe",
        locationLandmark: "Counter",
        status: "active",
        createdAt: "2026-12-10T10:00:00.000Z",
        updatedAt: "2026-12-10T10:00:00.000Z",
      },
    },
    caller: ownerCaller,
    requestId: "r-7",
    startedAt: Date.now(),
  });
  assert.equal(lostRes.status, 200);

  // Direct response link reports ("RSP-*" / "CLM-*") must never appear in public catalog listings
  await handleSandboxPostAction({
    body: {
      action: "createReport",
      report: {
        id: "found-rsp-1",
        caseNumber: "RSP-9001",
        type: "found",
        ownerId: finderCaller.uid,
        ownerName: "Maya F.",
        title: "Seiko Wristwatch",
        category: "Jewelry & Accessories",
        description: "Direct found response without duplicate public entry",
        imageUrl: null,
        extractedAttributes: {
          colors: ["Silver"],
          material: "Steel",
          brandOrModel: "Seiko",
          distinguishingMarks: [],
          summary: "Silver Seiko wristwatch",
          extractionMode: "manual",
        },
        eventDate: "2026-12-10T10:15:00.000Z",
        locationArea: "North Cafe",
        locationLandmark: "",
        status: "active",
        createdAt: "2026-12-10T10:15:00.000Z",
        updatedAt: "2026-12-10T10:15:00.000Z",
      },
    },
    caller: finderCaller,
    requestId: "r-7b",
    startedAt: Date.now(),
  });

  // Public GET must strip sealedClues and enforce owner isolation on ?privateForReportId
  const fullPublicBeforeRecover = await handleSandboxGet({
    caller: ownerCaller,
    privateForReportId: null,
    rawLimit: null,
    cursor: null,
  });
  assert.equal(
    fullPublicBeforeRecover.body.reports.some((r) => r.id === "found-rsp-1"),
    false
  );

  const publicList = await handleSandboxGet({
    caller: ownerCaller,
    privateForReportId: null,
    rawLimit: "1",
    cursor: null,
  });
  assert.equal(publicList.status, 200);
  assert.equal(publicList.body.hasMore, true);
  assert.equal(publicList.body.reports[0].sealedClues, undefined);

  const forbiddenPriv = await handleSandboxGet({
    caller: ownerCaller,
    privateForReportId: "found-1",
    rawLimit: null,
    cursor: null,
  });
  assert.equal(forbiddenPriv.status, 403);

  const ownerPriv = await handleSandboxGet({
    caller: finderCaller,
    privateForReportId: "found-1",
    rawLimit: null,
    cursor: null,
  });
  assert.equal(ownerPriv.status, 200);
  assert.equal(ownerPriv.body.privateData.handoffInstructions, "Security desk locker 4");

  // 4. Create Match & Deduplication & Cross-User Authorization
  const matchPayload = {
    id: "match-1",
    casePairCode: "MAT-1001",
    lostReportId: "lost-1",
    foundReportId: "found-1",
    lostOwnerId: ownerCaller.uid,
    foundOwnerId: finderCaller.uid,
    confidenceScore: 0.86,
    subScores: { visual: 0.9, description: 0.85, category: 1, location: 0.8, time: 1 },
    explanation: "Strong Seiko match",
    matchingMode: "deterministic-fallback",
    status: "candidate",
    verificationQuestions: ["What engraving is on the back?"],
    claimantAnswers: [],
    verificationAttempts: 0,
    advisoryEvaluation: null,
    finderDecisionNote: null,
    unlockedHandoffInstructions: null,
    createdAt: "2026-12-10T10:05:00.000Z",
    updatedAt: "2026-12-10T10:05:00.000Z",
  };

  const createdMatch = await handleSandboxPostAction({
    body: { action: "createMatch", match: matchPayload },
    caller: ownerCaller,
    requestId: "r-8",
    startedAt: Date.now(),
  });
  assert.equal(createdMatch.status, 200);

  const deduped = await handleSandboxPostAction({
    body: { action: "createMatch", match: { ...matchPayload, id: "match-2" } },
    caller: ownerCaller,
    requestId: "r-9",
    startedAt: Date.now(),
  });
  assert.equal(deduped.body.deduplicated, true);

  // 5. Verification attempts cap + Finder approval + Recovery state machine
  const wrongRoleAnswer = await handleSandboxPatchAction({
    body: { action: "submitAnswers", matchId: "match-1", answers: ["R.S. 2022"] },
    caller: finderCaller,
  });
  assert.equal(wrongRoleAnswer.status, 403);

  for (let i = 0; i < SECURITY_LIMITS.maxVerificationAttempts; i += 1) {
    const attempt = await handleSandboxPatchAction({
      body: { action: "submitAnswers", matchId: "match-1", answers: ["R.S. 2022"] },
      caller: ownerCaller,
    });
    assert.equal(attempt.status, 200);
  }

  const capped = await handleSandboxPatchAction({
    body: { action: "submitAnswers", matchId: "match-1", answers: ["R.S. 2022"] },
    caller: ownerCaller,
  });
  assert.equal(capped.status, 429);

  const prematureRecover = await handleSandboxPatchAction({
    body: { action: "markRecovered", matchId: "match-1" },
    caller: finderCaller,
  });
  assert.equal(prematureRecover.status, 400);

  const claimantApprove = await handleSandboxPatchAction({
    body: { action: "finderDecision", matchId: "match-1", decision: "approve" },
    caller: ownerCaller,
  });
  assert.equal(claimantApprove.status, 403);

  // 6. Notifications, getReportForMatching, reject decision, and pagination cursor before recovery cleanup
  assert.equal(
    (
      await handleSandboxPostAction({
        body: {
          action: "upsertUser",
          user: {
            uid: ownerCaller.uid,
            displayName: "Alex O.",
            email: ownerCaller.email,
            photoURL: null,
            isDemo: false,
            createdAt: "2026-12-10T08:00:00.000Z",
          },
        },
        caller: ownerCaller,
        requestId: "r-10",
        startedAt: Date.now(),
      })
    ).status,
    200
  );

  assert.equal(
    (
      await handleSandboxPostAction({
        body: { action: "getReportForMatching", reportId: "lost-1" },
        caller: ownerCaller,
        requestId: "r-11",
        startedAt: Date.now(),
      })
    ).status,
    200
  );

  assert.equal(
    (
      await handleSandboxPostAction({
        body: {
          action: "createNotification",
          notification: {
            id: "notif-1",
            userId: finderCaller.uid,
            type: "match_found",
            title: "Potential Match",
            body: "New match",
            relatedMatchId: "match-1",
            relatedReportId: "found-1",
            read: false,
            createdAt: "2026-12-10T10:10:00.000Z",
          },
        },
        caller: ownerCaller,
        requestId: "r-12",
        startedAt: Date.now(),
      })
    ).status,
    200
  );

  assert.equal(
    (
      await handleSandboxPostAction({
        body: {
          action: "createNotification",
          notification: {
            id: "notif-evil",
            userId: "stranger-uid",
            type: "match_found",
            title: "Bad",
            body: "No access",
            relatedMatchId: "match-1",
            relatedReportId: null,
            read: false,
            createdAt: "2026-12-10T10:11:00.000Z",
          },
        },
        caller: ownerCaller,
        requestId: "r-13",
        startedAt: Date.now(),
      })
    ).status,
    403
  );

  assert.equal(
    (
      await handleSandboxPatchAction({
        body: { action: "markNotificationsRead", notificationIds: ["notif-1"] },
        caller: finderCaller,
      })
    ).status,
    200
  );

  assert.equal(
    (
      await handleSandboxPatchAction({
        body: {
          action: "requestVerification",
          matchId: "match-1",
          questions: ["Updated question"],
        },
        caller: ownerCaller,
      })
    ).status,
    200
  );

  assert.equal(
    (
      await handleSandboxPatchAction({
        body: {
          action: "finderDecision",
          matchId: "match-1",
          decision: "reject",
          note: "Different watch model",
        },
        caller: finderCaller,
      })
    ).body.match.status,
    "rejected"
  );

  const page2 = await handleSandboxGet({
    caller: ownerCaller,
    privateForReportId: null,
    rawLimit: "1",
    cursor: publicList.body.nextCursor,
  });
  assert.equal(page2.status, 200);
  assert.equal(page2.body.reports.length, 1);
  assert.equal(page2.body.hasMore, false);

  // 7. Finder manual approval -> markRecovered -> automatic deletion of both reports
  const finderApprove = await handleSandboxPatchAction({
    body: {
      action: "finderDecision",
      matchId: "match-1",
      decision: "approve",
      note: "Exact match",
    },
    caller: finderCaller,
  });
  assert.equal(finderApprove.status, 200);
  assert.equal(finderApprove.body.match.status, "verified");
  assert.equal(
    finderApprove.body.match.unlockedHandoffInstructions,
    "Security desk locker 4"
  );

  const recovered = await handleSandboxPatchAction({
    body: { action: "markRecovered", matchId: "match-1" },
    caller: ownerCaller,
  });
  assert.equal(recovered.status, 200);
  assert.equal(recovered.body.match.status, "recovered");

  const bundle = await handleSandboxPatchAction({
    body: { action: "getMatchBundle", matchId: "match-1" },
    caller: ownerCaller,
  });
  assert.equal(bundle.status, 200);
  assert.equal(bundle.body.lostReport, null);
  assert.equal(bundle.body.foundReport, null);

  const afterRecoverGet = await handleSandboxGet({
    caller: null,
    privateForReportId: null,
    rawLimit: null,
    cursor: null,
  });
  assert.equal(afterRecoverGet.status, 200);
  assert.equal(
    afterRecoverGet.body.reports.some(
      (r) => r.id === "lost-1" || r.id === "found-1"
    ),
    false
  );
});

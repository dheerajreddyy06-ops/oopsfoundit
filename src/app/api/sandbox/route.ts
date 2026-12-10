import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { API_PAYLOAD_LIMITS, RATE_LIMITS } from "@/config/limits";
import {
  isServerFirebaseConfigured,
  verifyRequestCaller,
} from "@/services/auth-verify";
import { MAX_VERIFICATION_ATTEMPTS } from "@/services/firestore-server";
import { readLocalDb, updateLocalDb } from "@/services/local-store";
import type {
  AdvisoryEvaluation,
  ItemReport,
  MatchRecord,
  NotificationItem,
  PrivateVerificationData,
  UserProfile,
} from "@/types";
import { hashPasswordScrypt, verifyPasswordScrypt } from "@/utils/password";
import {
  checkRateLimit,
  getClientIp,
  readBoundedJson,
} from "@/utils/rate-limit";

function sandboxDisabledResponse() {
  return NextResponse.json(
    { error: "Local sandbox route is inactive when Firebase is configured." },
    { status: 404 }
  );
}

export async function GET(req: NextRequest) {
  if (isServerFirebaseConfigured()) return sandboxDisabledResponse();

  const rl = checkRateLimit(
    `sandbox-get:${getClientIp(req)}`,
    RATE_LIMITS.sandbox.max,
    RATE_LIMITS.sandbox.windowMs
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Wait ${rl.retryAfterSeconds}s and retry.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const caller = await verifyRequestCaller(req);
  const { searchParams } = new URL(req.url);
  const privateForReportId = searchParams.get("privateForReportId");
  const limitParam = Number(searchParams.get("limit") || "0");
  const cursor = searchParams.get("cursor");

  const db = await readLocalDb();

  if (privateForReportId) {
    if (!caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const priv = db.privateVerification[privateForReportId];
    if (!priv || priv.ownerId !== caller.uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    return NextResponse.json({ privateData: priv });
  }

  // Public reports (explicitly strip sealedClues from public listing responses)
  const sortedReports = Object.values(db.reports)
    .map((r) => ({ ...r, sealedClues: undefined }))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  let publicReports = sortedReports;
  let hasMore = false;
  let nextCursor: string | null = null;

  if (limitParam > 0) {
    let startIdx = 0;
    if (cursor) {
      const idx = sortedReports.findIndex((r) => r.createdAt < cursor);
      startIdx = idx === -1 ? sortedReports.length : idx;
    }
    const slice = sortedReports.slice(startIdx, startIdx + limitParam + 1);
    hasMore = slice.length > limitParam;
    publicReports = slice.slice(0, limitParam);
    nextCursor =
      hasMore && publicReports.length > 0
        ? publicReports[publicReports.length - 1].createdAt
        : null;
  }

  // Participant-only matches and user-only notifications
  const myMatches = caller
    ? Object.values(db.matches)
        .filter(
          (m) => m.lostOwnerId === caller.uid || m.foundOwnerId === caller.uid
        )
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    : [];

  const myNotifications = caller
    ? Object.values(db.notifications)
        .filter((n) => n.userId === caller.uid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];

  return NextResponse.json({
    reports: publicReports,
    hasMore,
    nextCursor,
    matches: myMatches,
    notifications: myNotifications,
  });
}

export async function POST(req: NextRequest) {
  if (isServerFirebaseConfigured()) return sandboxDisabledResponse();

  const rl = checkRateLimit(
    `sandbox-post:${getClientIp(req)}`,
    RATE_LIMITS.sandbox.max,
    RATE_LIMITS.sandbox.windowMs
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Wait ${rl.retryAfterSeconds}s and retry.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const bodyResult = await readBoundedJson<{
      action:
        | "sandboxRegister"
        | "sandboxSignIn"
        | "upsertUser"
        | "createReport"
        | "createMatch"
        | "createNotification"
        | "getReportForMatching";
      email?: string;
      password?: string;
      displayName?: string;
      user?: UserProfile;
      report?: ItemReport;
      sealedClues?: string | null;
      privateData?: PrivateVerificationData;
      match?: MatchRecord;
      notification?: NotificationItem;
      reportId?: string;
    }>(req, API_PAYLOAD_LIMITS.sandboxJsonBytes);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status }
      );
    }
    const body = bodyResult.data;

  if (body.action === "sandboxRegister") {
    const cleanEmail = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    const name = (body.displayName || "").trim() || cleanEmail.split("@")[0] || "Community Member";
    if (!cleanEmail || !cleanEmail.includes("@") || password.length < 6) {
      return NextResponse.json(
        { error: "Provide a valid email and a password of at least 6 characters." },
        { status: 400 }
      );
    }

    const regResult = await updateLocalDb((db) => {
      if (db.passwordHashes[cleanEmail]) {
        return { error: "An account with this email already exists.", status: 409 as const };
      }
      const uid = `user-${crypto.createHash("sha256").update(cleanEmail).digest("hex").slice(0, 16)}`;
      const profile: UserProfile = {
        uid,
        displayName: name,
        email: cleanEmail,
        photoURL: null,
        isDemo: false,
        createdAt: new Date().toISOString(),
      };
      db.passwordHashes[cleanEmail] = hashPasswordScrypt(password);
      db.users[uid] = profile;
      return { ok: true, user: profile };
    });

    if ("error" in regResult) {
      return NextResponse.json(
        { error: regResult.error },
        { status: regResult.status }
      );
    }
    return NextResponse.json(regResult);
  }

  if (body.action === "sandboxSignIn") {
    const cleanEmail = (body.email || "").trim().toLowerCase();
    const password = body.password || "";
    if (!cleanEmail || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 }
      );
    }

    const db = await readLocalDb();
    const storedHash = db.passwordHashes[cleanEmail];
    if (!storedHash || !verifyPasswordScrypt(password, storedHash)) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }
    const uid = `user-${crypto.createHash("sha256").update(cleanEmail).digest("hex").slice(0, 16)}`;
    const profile = db.users[uid] || {
      uid,
      displayName: cleanEmail.split("@")[0],
      email: cleanEmail,
      photoURL: null,
      isDemo: false,
      createdAt: new Date().toISOString(),
    };
    return NextResponse.json({ ok: true, user: profile });
  }

  const caller = await verifyRequestCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (body.action === "getReportForMatching" && body.reportId) {
    const db = await readLocalDb();
    const report = db.reports[body.reportId];
    if (!report) {
      return NextResponse.json({ error: "Report not found" }, { status: 404 });
    }
    const candidates = Object.values(db.reports).filter(
      (r) => r.id !== report.id && r.status !== "recovered"
    );
    return NextResponse.json({ sourceReport: report, candidateReports: candidates });
  }

  const result = await updateLocalDb((db) => {
    if (body.action === "upsertUser" && body.user) {
      if (body.user.uid !== caller.uid) {
        return { error: "Forbidden", status: 403 as const };
      }
      db.users[caller.uid] = body.user;
      return { ok: true };
    }

    if (body.action === "createReport" && body.report) {
      if (body.report.ownerId !== caller.uid) {
        return { error: "Forbidden", status: 403 as const };
      }
      const sealed = body.sealedClues ?? body.report.sealedClues ?? null;
      db.reports[body.report.id] = {
        ...body.report,
        sealedClues: null,
      };
      if (sealed) {
        db.reportSecrets[body.report.id] = {
          reportId: body.report.id,
          ownerId: caller.uid,
          sealedClues: sealed,
          createdAt: body.report.createdAt || new Date().toISOString(),
        };
      }
      if (body.privateData) {
        db.privateVerification[body.report.id] = {
          ...body.privateData,
          ownerId: caller.uid,
        };
      }
      return { ok: true, reportId: body.report.id };
    }

    if (body.action === "createMatch" && body.match) {
      if (
        body.match.lostOwnerId !== caller.uid &&
        body.match.foundOwnerId !== caller.uid
      ) {
        return { error: "Forbidden", status: 403 as const };
      }
      const existing = Object.values(db.matches).find(
        (m) =>
          m.lostReportId === body.match!.lostReportId &&
          m.foundReportId === body.match!.foundReportId
      );
      if (existing) {
        return { ok: true, matchId: existing.id, deduplicated: true };
      }
      db.matches[body.match.id] = {
        ...body.match,
        verificationAttempts: 0,
        status: "candidate",
        unlockedHandoffInstructions: null,
      };
      if (db.reports[body.match.lostReportId]?.status === "active") {
        db.reports[body.match.lostReportId].status = "matched";
      }
      if (db.reports[body.match.foundReportId]?.status === "active") {
        db.reports[body.match.foundReportId].status = "matched";
      }
      return { ok: true, matchId: body.match.id };
    }

    if (body.action === "createNotification" && body.notification) {
      const notif = body.notification;
      if (notif.userId !== caller.uid) {
        const match = notif.relatedMatchId
          ? db.matches[notif.relatedMatchId]
          : undefined;
        const callerIsParticipant =
          match &&
          (match.lostOwnerId === caller.uid || match.foundOwnerId === caller.uid);
        const recipientIsParticipant =
          match &&
          (match.lostOwnerId === notif.userId || match.foundOwnerId === notif.userId);
        if (!callerIsParticipant || !recipientIsParticipant) {
          return {
            error: "Forbidden: notification recipient must belong to related match.",
            status: 403 as const,
          };
        }
      }
      db.notifications[notif.id] = { ...notif, read: false };
      return { ok: true };
    }

    return { error: "Unsupported sandbox action", status: 400 as const };
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sandbox request failed." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  if (isServerFirebaseConfigured()) return sandboxDisabledResponse();

  const rl = checkRateLimit(
    `sandbox-patch:${getClientIp(req)}`,
    RATE_LIMITS.sandbox.max,
    RATE_LIMITS.sandbox.windowMs
  );
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Wait ${rl.retryAfterSeconds}s and retry.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  try {
    const caller = await verifyRequestCaller(req);
    if (!caller) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const bodyResult = await readBoundedJson<{
      action:
        | "requestVerification"
        | "submitAnswers"
        | "finderDecision"
        | "markRecovered"
        | "markNotificationsRead"
        | "getMatchBundle";
      matchId?: string;
      questions?: string[];
      answers?: string[];
      advisoryEvaluation?: AdvisoryEvaluation;
      decision?: "approve" | "reject";
      note?: string;
      notificationIds?: string[];
    }>(req, API_PAYLOAD_LIMITS.sandboxJsonBytes);
    if (!bodyResult.ok) {
      return NextResponse.json(
        { error: bodyResult.error },
        { status: bodyResult.status }
      );
    }
    const body = bodyResult.data;

  if (body.action === "getMatchBundle" && body.matchId) {
    const db = await readLocalDb();
    const match = db.matches[body.matchId];
    if (!match) {
      return NextResponse.json({ error: "Match not found" }, { status: 404 });
    }
    if (match.lostOwnerId !== caller.uid && match.foundOwnerId !== caller.uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const lostReport = db.reports[match.lostReportId] || null;
    const foundReport = db.reports[match.foundReportId] || null;
    return NextResponse.json({ match, lostReport, foundReport });
  }

  const result = await updateLocalDb((db) => {
    if (body.action === "markNotificationsRead") {
      for (const id of body.notificationIds || []) {
        const notif = db.notifications[id];
        if (notif && notif.userId === caller.uid) {
          notif.read = true;
        }
      }
      return { ok: true };
    }

    const match = body.matchId ? db.matches[body.matchId] : undefined;
    if (!match) {
      return { error: "Match not found", status: 404 as const };
    }
    if (match.lostOwnerId !== caller.uid && match.foundOwnerId !== caller.uid) {
      return { error: "Forbidden", status: 403 as const };
    }

    const now = new Date().toISOString();

    if (body.action === "requestVerification") {
      match.verificationQuestions =
        body.questions && body.questions.length > 0
          ? body.questions
          : match.verificationQuestions;
      match.status = "verification_requested";
      match.updatedAt = now;
      return { ok: true, match };
    }

    if (body.action === "submitAnswers") {
      if (match.lostOwnerId !== caller.uid) {
        return {
          error: "Only the lost-item claimant may submit answers.",
          status: 403 as const,
        };
      }
      const attempts = Number(match.verificationAttempts || 0);
      if (attempts >= MAX_VERIFICATION_ATTEMPTS) {
        return {
          error: `Maximum ${MAX_VERIFICATION_ATTEMPTS} verification attempts reached.`,
          status: 429 as const,
        };
      }
      match.claimantAnswers = body.answers || [];
      match.advisoryEvaluation = body.advisoryEvaluation || null;
      match.verificationAttempts = attempts + 1;
      match.status = "verification_submitted";
      match.updatedAt = now;
      return { ok: true, match };
    }

    if (body.action === "finderDecision") {
      if (match.foundOwnerId !== caller.uid) {
        return {
          error: "Only the finder can approve or reject ownership.",
          status: 403 as const,
        };
      }
      if (body.decision === "approve") {
        const priv = db.privateVerification[match.foundReportId];
        match.status = "verified";
        match.finderDecisionNote = body.note || "Ownership confirmed by finder.";
        match.unlockedHandoffInstructions =
          priv?.handoffInstructions ||
          "Finder approved your claim. Coordinate pickup via the finder note or local safe public spot.";
      } else {
        match.status = "rejected";
        match.finderDecisionNote =
          body.note || "Claim could not be verified from provided answers.";
        match.unlockedHandoffInstructions = null;
      }
      match.updatedAt = now;
      return { ok: true, match };
    }

    if (body.action === "markRecovered") {
      if (match.status !== "verified") {
        return {
          error: "Match must be verified before marking recovered.",
          status: 400 as const,
        };
      }
      match.status = "recovered";
      match.updatedAt = now;
      if (db.reports[match.lostReportId]) {
        db.reports[match.lostReportId].status = "recovered";
        db.reports[match.lostReportId].updatedAt = now;
      }
      if (db.reports[match.foundReportId]) {
        db.reports[match.foundReportId].status = "recovered";
        db.reports[match.foundReportId].updatedAt = now;
      }
      return { ok: true, match };
    }

    return { error: "Unsupported action", status: 400 as const };
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sandbox request failed." },
      { status: 500 }
    );
  }
}

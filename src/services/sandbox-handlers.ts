/**
 * @module services/sandbox-handlers
 * Modular business logic for Local Sandbox Mode (isolated from HTTP transport)
 * covering user registration/sign-in, report creation, claim matching,
 * verification attempts, finder approval decisions, and notifications.
 */
import crypto from "node:crypto";
import { API_ENDPOINTS, FIELD_LIMITS, PAGINATION, SECURITY_LIMITS } from "@/config/limits";
import type { VerifiedCaller } from "@/services/auth-verify";
import {
  readLocalDb,
  updateLocalDb,
  type LocalSandboxDatabase,
} from "@/services/local-store";
import type {
  AdvisoryEvaluation,
  ExtractedAttributes,
  ItemReport,
  MatchRecord,
  NotificationItem,
  PrivateVerificationData,
  UserProfile,
} from "@/types";
import { logApiEvent } from "@/utils/logger";
import { hashPasswordScrypt, verifyPasswordScrypt } from "@/utils/password";
import {
  compareReportsByLatestListing,
  isAllowedImageSourceUrl,
  isDirectResponseReport,
  sanitizeExtractedAttributes,
} from "@/utils/validation";

export type HandlerResult<T = Record<string, unknown>> =
  | ({ status: number; body: T } & { ok: true })
  | ({ status: number; body: { error: string } } & { ok: false });

export interface SandboxPostBody {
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
}

export interface SandboxPatchBody {
  action:
    | "requestVerification"
    | "submitAnswers"
    | "finderDecision"
    | "markRecovered"
    | "markNotificationsRead"
    | "getMatchBundle"
    | "updateReportImage";
  matchId?: string;
  reportId?: string;
  imageUrl?: string;
  extractedAttributes?: ExtractedAttributes;
  questions?: string[];
  answers?: string[];
  advisoryEvaluation?: AdvisoryEvaluation;
  decision?: "approve" | "reject";
  note?: string;
  notificationIds?: string[];
}

function okResult<T>(body: T, status = 200): HandlerResult<T> {
  return { ok: true, status, body };
}

function errResult(error: string, status: number): HandlerResult<never> {
  return { ok: false, status, body: { error } };
}

function deriveSandboxUserUid(cleanEmail: string): string {
  const hash = crypto.createHash("sha256").update(cleanEmail).digest("hex").slice(0, 16);
  return `user-${hash}`;
}

export async function handleSandboxGet(params: {
  caller: VerifiedCaller | null;
  privateForReportId: string | null;
  rawLimit: string | null;
  cursor: string | null;
}): Promise<HandlerResult> {
  const db = await readLocalDb();

  if (params.privateForReportId) {
    if (!params.caller) return errResult("Unauthorized", 401);
    const priv = db.privateVerification[params.privateForReportId];
    if (!priv || priv.ownerId !== params.caller.uid) {
      return errResult("Forbidden", 403);
    }
    return okResult({ privateData: priv });
  }

  const parsedLimit = Number.parseInt(params.rawLimit || "0", 10);
  const limitParam =
    Number.isFinite(parsedLimit) && parsedLimit > 0
      ? Math.min(parsedLimit, PAGINATION.maxSandboxListLimit)
      : 0;

  // Explicitly strip sealedClues and hide recovered or internal direct-response links
  const sortedReports = Object.values(db.reports)
    .filter((r) => r.status !== "recovered" && !isDirectResponseReport(r))
    .map((r) => ({ ...r, sealedClues: undefined }))
    .sort(compareReportsByLatestListing);

  let publicReports = sortedReports;
  let hasMore = false;
  let nextCursor: string | null = null;

  if (limitParam > 0) {
    const startIdx = params.cursor
      ? (() => {
          const idx = sortedReports.findIndex((r) => r.createdAt < params.cursor!);
          return idx === -1 ? sortedReports.length : idx;
        })()
      : 0;
    const slice = sortedReports.slice(startIdx, startIdx + limitParam + 1);
    hasMore = slice.length > limitParam;
    publicReports = slice.slice(0, limitParam);
    nextCursor =
      hasMore && publicReports.length > 0
        ? publicReports[publicReports.length - 1].createdAt
        : null;
  }

  const callerUid = params.caller?.uid;
  const myMatches = callerUid
    ? Object.values(db.matches)
        .filter((m) => m.lostOwnerId === callerUid || m.foundOwnerId === callerUid)
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    : [];

  const myNotifications = callerUid
    ? Object.values(db.notifications)
        .filter((n) => n.userId === callerUid)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    : [];

  return okResult({
    reports: publicReports,
    hasMore,
    nextCursor,
    matches: myMatches,
    notifications: myNotifications,
  });
}

async function handleRegister(body: SandboxPostBody): Promise<HandlerResult> {
  const cleanEmail = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  const name =
    (body.displayName || "").trim() || cleanEmail.split("@")[0] || "Community Member";

  if (
    !cleanEmail ||
    !cleanEmail.includes("@") ||
    password.length < FIELD_LIMITS.minPasswordLength
  ) {
    return errResult(
      `Provide a valid email and a password of at least ${FIELD_LIMITS.minPasswordLength} characters.`,
      400
    );
  }

  const res = await updateLocalDb<
    | { ok: false; error: string; status: 409 }
    | { ok: true; user: UserProfile }
  >((db) => {
    if (db.passwordHashes[cleanEmail]) {
      return {
        ok: false,
        error: "An account with this email already exists.",
        status: 409,
      };
    }
    const uid = deriveSandboxUserUid(cleanEmail);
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

  if (!res.ok) return errResult(res.error, res.status);
  return okResult({ ok: true, user: res.user });
}

async function handleSignIn(
  body: SandboxPostBody,
  requestId: string,
  startedAt: number
): Promise<HandlerResult> {
  const cleanEmail = (body.email || "").trim().toLowerCase();
  const password = body.password || "";
  if (!cleanEmail || !password) {
    return errResult("Email and password are required.", 400);
  }

  const db = await readLocalDb();
  const storedHash = db.passwordHashes[cleanEmail];
  if (!storedHash || !verifyPasswordScrypt(password, storedHash)) {
    logApiEvent({
      route: API_ENDPOINTS.sandbox,
      requestId,
      status: 401,
      latencyMs: Date.now() - startedAt,
      meta: { action: "sandboxSignIn", errorCode: "invalid_credentials" },
    });
    return errResult("Invalid email or password.", 401);
  }

  const uid = deriveSandboxUserUid(cleanEmail);
  const profile = db.users[uid] || {
    uid,
    displayName: cleanEmail.split("@")[0],
    email: cleanEmail,
    photoURL: null,
    isDemo: false,
    createdAt: new Date().toISOString(),
  };
  return okResult({ ok: true, user: profile });
}

function mutatePostAction(
  db: LocalSandboxDatabase,
  caller: VerifiedCaller,
  body: SandboxPostBody
): { ok: true; data: Record<string, unknown> } | { error: string; status: number } {
  if (body.action === "upsertUser" && body.user) {
    if (body.user.uid !== caller.uid) return { error: "Forbidden", status: 403 };
    db.users[caller.uid] = body.user;
    return { ok: true, data: { ok: true } };
  }

  if (body.action === "createReport" && body.report) {
    if (body.report.ownerId !== caller.uid) return { error: "Forbidden", status: 403 };
    const sealed = body.sealedClues ?? body.report.sealedClues ?? null;
    db.reports[body.report.id] = { ...body.report, sealedClues: null };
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
    return { ok: true, data: { ok: true, reportId: body.report.id } };
  }

  if (body.action === "createMatch" && body.match) {
    if (
      body.match.lostOwnerId !== caller.uid &&
      body.match.foundOwnerId !== caller.uid
    ) {
      return { error: "Forbidden", status: 403 };
    }
    const existing = Object.values(db.matches).find(
      (m) =>
        m.lostReportId === body.match!.lostReportId &&
        m.foundReportId === body.match!.foundReportId
    );
    if (existing) {
      return {
        ok: true,
        data: { ok: true, matchId: existing.id, deduplicated: true },
      };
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
    return { ok: true, data: { ok: true, matchId: body.match.id } };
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
          status: 403,
        };
      }
    }
    db.notifications[notif.id] = { ...notif, read: false };
    return { ok: true, data: { ok: true } };
  }

  return { error: "Unsupported sandbox action", status: 400 };
}

export async function handleSandboxPostAction(params: {
  body: SandboxPostBody;
  caller: VerifiedCaller | null;
  requestId: string;
  startedAt: number;
}): Promise<HandlerResult> {
  const { body, caller, requestId, startedAt } = params;
  if (body.action === "sandboxRegister") return handleRegister(body);
  if (body.action === "sandboxSignIn") return handleSignIn(body, requestId, startedAt);
  if (!caller) return errResult("Unauthorized", 401);

  if (body.action === "getReportForMatching" && body.reportId) {
    const db = await readLocalDb();
    const report = db.reports[body.reportId];
    if (!report) return errResult("Report not found", 404);
    const candidateReports = Object.values(db.reports).filter(
      (r) => r.id !== report.id && r.status !== "recovered" && !isDirectResponseReport(r)
    );
    return okResult({ sourceReport: report, candidateReports });
  }

  const outcome = await updateLocalDb((db) => mutatePostAction(db, caller, body));
  if ("error" in outcome) return errResult(outcome.error, outcome.status);
  return okResult(outcome.data);
}

function mutatePatchMatch(
  db: LocalSandboxDatabase,
  caller: VerifiedCaller,
  body: SandboxPatchBody
): { ok: true; data: Record<string, unknown> } | { error: string; status: number } {
  if (body.action === "markNotificationsRead") {
    for (const id of body.notificationIds || []) {
      const notif = db.notifications[id];
      if (notif && notif.userId === caller.uid) notif.read = true;
    }
    return { ok: true, data: { ok: true } };
  }

  if (body.action === "updateReportImage") {
    const report = body.reportId ? db.reports[body.reportId] : undefined;
    if (!report) return { error: "Report not found", status: 404 };
    if (report.ownerId !== caller.uid) {
      return { error: "Forbidden: only the item reporter can update its photo.", status: 403 };
    }
    if (!body.imageUrl || !isAllowedImageSourceUrl(body.imageUrl)) {
      return { error: "Invalid image URL.", status: 400 };
    }
    report.imageUrl = body.imageUrl;
    if (body.extractedAttributes) {
      report.extractedAttributes = sanitizeExtractedAttributes(body.extractedAttributes);
    }
    report.updatedAt = new Date().toISOString();
    return { ok: true, data: { ok: true, report: { ...report, sealedClues: undefined } } };
  }

  const match = body.matchId ? db.matches[body.matchId] : undefined;
  if (!match) return { error: "Match not found", status: 404 };
  if (match.lostOwnerId !== caller.uid && match.foundOwnerId !== caller.uid) {
    return { error: "Forbidden", status: 403 };
  }

  const now = new Date().toISOString();

  if (body.action === "requestVerification") {
    if (body.questions && body.questions.length > 0) {
      match.verificationQuestions = body.questions;
    }
    match.status = "verification_requested";
    match.updatedAt = now;
    return { ok: true, data: { ok: true, match } };
  }

  if (body.action === "submitAnswers") {
    if (match.lostOwnerId !== caller.uid) {
      return { error: "Only the lost-item claimant may submit answers.", status: 403 };
    }
    const attempts = Number(match.verificationAttempts || 0);
    if (attempts >= SECURITY_LIMITS.maxVerificationAttempts) {
      return {
        error: `Maximum ${SECURITY_LIMITS.maxVerificationAttempts} verification attempts reached.`,
        status: 429,
      };
    }
    match.claimantAnswers = body.answers || [];
    match.advisoryEvaluation = body.advisoryEvaluation || null;
    match.verificationAttempts = attempts + 1;
    match.status = "verification_submitted";
    match.updatedAt = now;
    return { ok: true, data: { ok: true, match } };
  }

  if (body.action === "finderDecision") {
    if (match.foundOwnerId !== caller.uid) {
      return { error: "Only the finder can approve or reject ownership.", status: 403 };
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
    return { ok: true, data: { ok: true, match } };
  }

  if (body.action === "markRecovered") {
    if (match.status !== "verified") {
      return { error: "Match must be verified before marking recovered.", status: 400 };
    }
    match.status = "recovered";
    match.updatedAt = now;
    delete db.reports[match.lostReportId];
    delete db.reports[match.foundReportId];
    delete db.reportSecrets[match.foundReportId];
    delete db.privateVerification[match.foundReportId];
    return { ok: true, data: { ok: true, match } };
  }

  return { error: "Unsupported action", status: 400 };
}

export async function handleSandboxPatchAction(params: {
  body: SandboxPatchBody;
  caller: VerifiedCaller;
}): Promise<HandlerResult> {
  const { body, caller } = params;
  if (body.action === "getMatchBundle" && body.matchId) {
    const db = await readLocalDb();
    const match = db.matches[body.matchId];
    if (!match) return errResult("Match not found", 404);
    if (match.lostOwnerId !== caller.uid && match.foundOwnerId !== caller.uid) {
      return errResult("Forbidden", 403);
    }
    return okResult({
      match,
      lostReport: db.reports[match.lostReportId] || null,
      foundReport: db.reports[match.foundReportId] || null,
    });
  }

  const outcome = await updateLocalDb((db) => mutatePatchMatch(db, caller, body));
  if ("error" in outcome) return errResult(outcome.error, outcome.status);
  return okResult(outcome.data);
}

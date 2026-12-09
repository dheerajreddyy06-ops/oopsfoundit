"use client";

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseDb, isFirebaseConfigured } from "@/config/firebase-client";

function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === "string") return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === "function") {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

function normalizeReport(id: string, raw: Record<string, unknown>): ItemReport {
  return {
    ...(raw as unknown as ItemReport),
    id,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

function normalizeMatch(id: string, raw: Record<string, unknown>): MatchRecord {
  return {
    ...(raw as unknown as MatchRecord),
    id,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

function normalizeNotification(
  id: string,
  raw: Record<string, unknown>
): NotificationItem {
  return {
    ...(raw as unknown as NotificationItem),
    id,
    createdAt: toIsoString(raw.createdAt),
  };
}
import type {
  AdvisoryEvaluation,
  ExtractedAttributes,
  ItemCategory,
  ItemReport,
  MatchRecord,
  NotificationItem,
  NotificationType,
  PrivateClue,
  PrivateVerificationData,
  ReportType,
  UserProfile,
} from "@/types";
import { generateCaseNumber } from "@/utils/validation";

export interface CallerSession {
  uid: string;
  email: string;
  displayName: string;
  getIdToken: () => Promise<string | null>;
}

async function buildAuthHeaders(
  session: CallerSession
): Promise<Record<string, string>> {
  const token = await session.getIdToken();
  if (token) {
    return {
      Authorization: `Bearer ${token}`,
    };
  }
  return {
    "x-sandbox-uid": session.uid,
    "x-sandbox-email": session.email,
    "x-sandbox-name": session.displayName,
  };
}

export async function upsertUserProfile(
  session: CallerSession,
  profile: UserProfile
): Promise<void> {
  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return;
    await setDoc(
      doc(db, "users", profile.uid),
      {
        uid: profile.uid,
        displayName: profile.displayName,
        email: profile.email,
        photoURL: profile.photoURL,
        isDemo: profile.isDemo,
        createdAt: Timestamp.fromDate(new Date(profile.createdAt)),
        updatedAt: Timestamp.now(),
      },
      { merge: true }
    );
    return;
  }

  const headers = await buildAuthHeaders(session);
  await fetch("/api/sandbox", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ action: "upsertUser", user: profile }),
  });
}

export async function uploadImageFile(
  session: CallerSession,
  file: File
): Promise<{ url: string; storageMode: string }> {
  const headers = await buildAuthHeaders(session);
  const form = new FormData();
  form.append("file", file);

  const res = await fetch("/api/upload", {
    method: "POST",
    headers,
    body: form,
  });
  const data = (await res.json()) as {
    url?: string;
    storageMode?: string;
    error?: string;
  };
  if (!res.ok || !data.url) {
    throw new Error(data.error || "Image upload failed.");
  }
  return { url: data.url, storageMode: data.storageMode || "local-inline" };
}

export async function analyzeUploadedImage(
  session: CallerSession,
  imageUrl: string
): Promise<{ suggestedCategory: ItemCategory; attributes: ExtractedAttributes }> {
  const headers = await buildAuthHeaders(session);
  const res = await fetch("/api/analyze-image", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ imageUrl }),
  });
  const data = (await res.json()) as {
    suggestedCategory?: ItemCategory;
    attributes?: ExtractedAttributes;
    error?: string;
  };
  if (!res.ok || !data.attributes) {
    throw new Error(data.error || "Image analysis failed.");
  }
  return {
    suggestedCategory: data.suggestedCategory || "Other",
    attributes: data.attributes,
  };
}

export async function listPublicReports(): Promise<ItemReport[]> {
  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return [];
    const q = query(collection(db, "reports"), orderBy("createdAt", "desc"));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      ...normalizeReport(d.id, d.data()),
      sealedClues: undefined,
    }));
  }

  const res = await fetch("/api/sandbox", { cache: "no-store" });
  if (!res.ok) return [];
  const data = (await res.json()) as { reports?: ItemReport[] };
  return data.reports || [];
}

export async function getUserDashboardData(session: CallerSession): Promise<{
  reports: ItemReport[];
  matches: MatchRecord[];
  notifications: NotificationItem[];
}> {
  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return { reports: [], matches: [], notifications: [] };

    const allReportsSnap = await getDocs(
      query(collection(db, "reports"), orderBy("createdAt", "desc"))
    );
    const reports = allReportsSnap.docs.map((d) => ({
      ...normalizeReport(d.id, d.data()),
      sealedClues: undefined,
    }));

    // Single-field where queries + in-memory sort avoid composite index requirements
    const [lostMatchesSnap, foundMatchesSnap, notifSnap] = await Promise.all([
      getDocs(
        query(collection(db, "matches"), where("lostOwnerId", "==", session.uid))
      ),
      getDocs(
        query(collection(db, "matches"), where("foundOwnerId", "==", session.uid))
      ),
      getDocs(
        query(collection(db, "notifications"), where("userId", "==", session.uid))
      ),
    ]);

    const matchMap = new Map<string, MatchRecord>();
    for (const d of [...lostMatchesSnap.docs, ...foundMatchesSnap.docs]) {
      matchMap.set(d.id, normalizeMatch(d.id, d.data()));
    }
    const matches = Array.from(matchMap.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );

    const notifications = notifSnap.docs
      .map((d) => normalizeNotification(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { reports, matches, notifications };
  }

  const headers = await buildAuthHeaders(session);
  const res = await fetch("/api/sandbox", { headers, cache: "no-store" });
  if (!res.ok) return { reports: [], matches: [], notifications: [] };
  const data = (await res.json()) as {
    reports?: ItemReport[];
    matches?: MatchRecord[];
    notifications?: NotificationItem[];
  };
  return {
    reports: data.reports || [],
    matches: data.matches || [],
    notifications: data.notifications || [],
  };
}

export interface CreateReportInput {
  type: ReportType;
  title: string;
  category: ItemCategory;
  description: string;
  imageUrl: string | null;
  extractedAttributes: ExtractedAttributes;
  eventDate: string;
  locationArea: string;
  locationLandmark: string;
  clues?: PrivateClue[];
  handoffInstructions?: string;
}

async function createNotificationRecord(
  session: CallerSession,
  input: {
    userId: string;
    type: NotificationType;
    title: string;
    body: string;
    relatedMatchId?: string | null;
    relatedReportId?: string | null;
  }
): Promise<void> {
  const notif: NotificationItem = {
    id: crypto.randomUUID(),
    userId: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    relatedMatchId: input.relatedMatchId || null,
    relatedReportId: input.relatedReportId || null,
    read: false,
    createdAt: new Date().toISOString(),
  };

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return;
    await setDoc(doc(db, "notifications", notif.id), {
      ...notif,
      createdAt: Timestamp.fromDate(new Date(notif.createdAt)),
    });
    return;
  }

  const headers = await buildAuthHeaders(session);
  await fetch("/api/sandbox", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ action: "createNotification", notification: notif }),
  });
}

export async function createReportAndRunMatching(
  session: CallerSession,
  input: CreateReportInput
): Promise<{ report: ItemReport; createdMatches: MatchRecord[] }> {
  const now = new Date().toISOString();
  const reportId = crypto.randomUUID();
  const headers = await buildAuthHeaders(session);

  let sealedClues: string | null = null;
  let verificationQuestions: string[] = [];
  let privateData: PrivateVerificationData | undefined;

  if (input.type === "found") {
    const clues = input.clues || [];
    if (clues.length === 0) {
      throw new Error("Please add at least 1 private ownership clue.");
    }
    const sealRes = await fetch("/api/seal-clues", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        clues,
        itemTitle: input.title,
        category: input.category,
      }),
    });
    const sealData = (await sealRes.json()) as {
      sealedClues?: string;
      verificationQuestions?: string[];
      error?: string;
    };
    if (!sealRes.ok || !sealData.sealedClues) {
      throw new Error(sealData.error || "Unable to seal private verification clues.");
    }
    sealedClues = sealData.sealedClues;
    verificationQuestions = sealData.verificationQuestions || [];
    privateData = {
      ownerId: session.uid,
      clues,
      handoffInstructions:
        input.handoffInstructions?.trim() ||
        "Coordinate pickup at a well-lit public location.",
      updatedAt: now,
    };
  }

  const report: ItemReport = {
    id: reportId,
    caseNumber: generateCaseNumber(input.type),
    type: input.type,
    ownerId: session.uid,
    ownerName: session.displayName,
    title: input.title.trim(),
    category: input.category,
    description: input.description.trim(),
    imageUrl: input.imageUrl,
    extractedAttributes: input.extractedAttributes,
    eventDate: input.eventDate,
    locationArea: input.locationArea.trim(),
    locationLandmark: input.locationLandmark.trim(),
    status: "active",
    sealedClues,
    verificationQuestions,
    createdAt: now,
    updatedAt: now,
  };

  let candidateReports: ItemReport[] = [];

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore is unavailable.");

    const nowTs = Timestamp.fromDate(new Date(now));
    await setDoc(doc(db, "reports", report.id), {
      ...report,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    if (privateData) {
      await setDoc(
        doc(db, "reports", report.id, "private", "verification"),
        {
          ...privateData,
          createdAt: nowTs,
          updatedAt: nowTs,
        }
      );
    }

    const oppType = report.type === "lost" ? "found" : "lost";
    const oppSnap = await getDocs(
      query(collection(db, "reports"), where("type", "==", oppType))
    );
    candidateReports = oppSnap.docs
      .map((d) => normalizeReport(d.id, d.data()))
      .filter((r) => r.status !== "recovered");
  } else {
    const saveRes = await fetch("/api/sandbox", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        action: "createReport",
        report,
        privateData,
      }),
    });
    if (!saveRes.ok) {
      const errData = (await saveRes.json()) as { error?: string };
      throw new Error(errData.error || "Failed to save report.");
    }

    const candRes = await fetch("/api/sandbox", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ action: "getReportForMatching", reportId: report.id }),
    });
    if (candRes.ok) {
      const candData = (await candRes.json()) as {
        candidateReports?: ItemReport[];
      };
      candidateReports = candData.candidateReports || [];
    }
  }

  // Run Two-Stage AI / Deterministic Matching Engine
  const matchRes = await fetch("/api/match", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      sourceReport: report,
      candidateReports,
    }),
  });

  if (!matchRes.ok) {
    return { report, createdMatches: [] };
  }

  const matchData = (await matchRes.json()) as {
    matches?: Array<{
      lostReportId: string;
      foundReportId: string;
      lostOwnerId: string;
      foundOwnerId: string;
      confidenceScore: number;
      subScores: MatchRecord["subScores"];
      explanation: string;
      matchingMode: MatchRecord["matchingMode"];
      verificationQuestions: string[];
    }>;
  };

  const createdMatches: MatchRecord[] = [];

  for (const m of matchData.matches || []) {
    const matchRecord: MatchRecord = {
      id: crypto.randomUUID(),
      casePairCode: `M-${Math.floor(1000 + Math.random() * 9000)}`,
      lostReportId: m.lostReportId,
      foundReportId: m.foundReportId,
      lostOwnerId: m.lostOwnerId,
      foundOwnerId: m.foundOwnerId,
      confidenceScore: m.confidenceScore,
      subScores: m.subScores,
      explanation: m.explanation,
      matchingMode: m.matchingMode,
      status: "candidate",
      verificationQuestions: m.verificationQuestions || [],
      claimantAnswers: [],
      advisoryEvaluation: null,
      finderDecisionNote: null,
      unlockedHandoffInstructions: null,
      createdAt: now,
      updatedAt: now,
    };

    if (isFirebaseConfigured()) {
      const db = getFirebaseDb();
      if (db) {
        const ts = Timestamp.fromDate(new Date(now));
        await setDoc(doc(db, "matches", matchRecord.id), {
          ...matchRecord,
          createdAt: ts,
          updatedAt: ts,
        });
        await updateDoc(doc(db, "reports", m.lostReportId), {
          status: "matched",
          updatedAt: ts,
        });
        await updateDoc(doc(db, "reports", m.foundReportId), {
          status: "matched",
          updatedAt: ts,
        });
      }
    } else {
      await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ action: "createMatch", match: matchRecord }),
      });
    }

    createdMatches.push(matchRecord);

    const pct = Math.round(matchRecord.confidenceScore * 100);
    await Promise.all([
      createNotificationRecord(session, {
        userId: matchRecord.lostOwnerId,
        type: "match_found",
        title: `Potential ${pct}% Match Found`,
        body: `Case ${matchRecord.casePairCode} matched your lost item report. Review explanations and start ownership verification.`,
        relatedMatchId: matchRecord.id,
        relatedReportId: matchRecord.lostReportId,
      }),
      createNotificationRecord(session, {
        userId: matchRecord.foundOwnerId,
        type: "match_found",
        title: `Potential ${pct}% Match Found`,
        body: `Case ${matchRecord.casePairCode} matched a found item you reported. Wait for the claimant to verify ownership.`,
        relatedMatchId: matchRecord.id,
        relatedReportId: matchRecord.foundReportId,
      }),
    ]);
  }

  return { report, createdMatches };
}

export async function getMatchBundle(
  session: CallerSession,
  matchId: string
): Promise<{
  match: MatchRecord;
  lostReport: ItemReport | null;
  foundReport: ItemReport | null;
} | null> {
  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return null;

    const matchSnap = await getDoc(doc(db, "matches", matchId));
    if (!matchSnap.exists()) return null;
    const match = normalizeMatch(matchSnap.id, matchSnap.data());

    const [lostSnap, foundSnap] = await Promise.all([
      getDoc(doc(db, "reports", match.lostReportId)),
      getDoc(doc(db, "reports", match.foundReportId)),
    ]);

    return {
      match,
      lostReport: lostSnap.exists()
        ? normalizeReport(lostSnap.id, lostSnap.data())
        : null,
      foundReport: foundSnap.exists()
        ? normalizeReport(foundSnap.id, foundSnap.data())
        : null,
    };
  }

  const headers = await buildAuthHeaders(session);
  const res = await fetch("/api/sandbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ action: "getMatchBundle", matchId }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    match: MatchRecord;
    lostReport: ItemReport | null;
    foundReport: ItemReport | null;
  };
  return data;
}

export async function requestOwnershipVerification(
  session: CallerSession,
  match: MatchRecord,
  foundReport: ItemReport
): Promise<MatchRecord> {
  const headers = await buildAuthHeaders(session);
  let questions = foundReport.verificationQuestions || [];

  if (questions.length === 0 && foundReport.sealedClues) {
    const qRes = await fetch("/api/verify/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        sealedClues: foundReport.sealedClues,
        itemTitle: foundReport.title,
        category: foundReport.category,
      }),
    });
    if (qRes.ok) {
      const qData = (await qRes.json()) as { questions?: string[] };
      questions = qData.questions || [];
    }
  }

  if (questions.length === 0) {
    questions = [
      `Describe one non-public identifying detail or hidden mark on this ${foundReport.title}.`,
    ];
  }

  const now = new Date().toISOString();

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");
    await updateDoc(doc(db, "matches", match.id), {
      verificationQuestions: questions,
      status: "verification_requested",
      updatedAt: Timestamp.fromDate(new Date(now)),
    });
    await createNotificationRecord(session, {
      userId: match.foundOwnerId,
      type: "verification_requested",
      title: `Verification Started (${match.casePairCode})`,
      body: "A claimant has requested ownership verification questions for your found report.",
      relatedMatchId: match.id,
    });
    return {
      ...match,
      verificationQuestions: questions,
      status: "verification_requested",
      updatedAt: now,
    };
  }

  const res = await fetch("/api/sandbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      action: "requestVerification",
      matchId: match.id,
      questions,
    }),
  });
  const data = (await res.json()) as { match?: MatchRecord; error?: string };
  if (!res.ok || !data.match) {
    throw new Error(data.error || "Unable to start ownership verification.");
  }
  await createNotificationRecord(session, {
    userId: match.foundOwnerId,
    type: "verification_requested",
    title: `Verification Started (${match.casePairCode})`,
    body: "A claimant has requested ownership verification questions for your found report.",
    relatedMatchId: match.id,
  });
  return data.match;
}

export async function submitVerificationAnswers(
  session: CallerSession,
  match: MatchRecord,
  foundReport: ItemReport,
  answers: string[]
): Promise<MatchRecord> {
  const headers = await buildAuthHeaders(session);

  const evalRes = await fetch("/api/verify/evaluate", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      sealedClues: foundReport.sealedClues || "",
      questions: match.verificationQuestions,
      answers,
    }),
  });

  const evalData = (await evalRes.json()) as {
    advisoryEvaluation?: AdvisoryEvaluation;
    error?: string;
  };
  if (!evalRes.ok || !evalData.advisoryEvaluation) {
    throw new Error(evalData.error || "Failed to evaluate verification answers.");
  }

  const now = new Date().toISOString();

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");
    await updateDoc(doc(db, "matches", match.id), {
      claimantAnswers: answers,
      advisoryEvaluation: evalData.advisoryEvaluation,
      status: "verification_submitted",
      updatedAt: Timestamp.fromDate(new Date(now)),
    });
    await createNotificationRecord(session, {
      userId: match.foundOwnerId,
      type: "verification_submitted",
      title: `Verification Answers Ready (${match.casePairCode})`,
      body: "Claimant submitted ownership verification answers. Review and manually confirm.",
      relatedMatchId: match.id,
    });
    return {
      ...match,
      claimantAnswers: answers,
      advisoryEvaluation: evalData.advisoryEvaluation,
      status: "verification_submitted",
      updatedAt: now,
    };
  }

  const res = await fetch("/api/sandbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      action: "submitAnswers",
      matchId: match.id,
      answers,
      advisoryEvaluation: evalData.advisoryEvaluation,
    }),
  });
  const data = (await res.json()) as { match?: MatchRecord; error?: string };
  if (!res.ok || !data.match) {
    throw new Error(data.error || "Failed to submit answers.");
  }
  await createNotificationRecord(session, {
    userId: match.foundOwnerId,
    type: "verification_submitted",
    title: `Verification Answers Ready (${match.casePairCode})`,
    body: "Claimant submitted ownership verification answers. Review and manually confirm.",
    relatedMatchId: match.id,
  });
  return data.match;
}

export async function submitFinderDecision(
  session: CallerSession,
  match: MatchRecord,
  decision: "approve" | "reject",
  note?: string
): Promise<MatchRecord> {
  const now = new Date().toISOString();

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");

    let unlockedHandoffInstructions: string | null = null;
    if (decision === "approve") {
      const privSnap = await getDoc(
        doc(db, "reports", match.foundReportId, "private", "verification")
      );
      if (privSnap.exists()) {
        const priv = privSnap.data() as PrivateVerificationData;
        unlockedHandoffInstructions = priv.handoffInstructions;
      } else {
        unlockedHandoffInstructions =
          "Ownership verified by finder. Please arrange pickup at a safe public venue.";
      }
    }

    const nextStatus = decision === "approve" ? "verified" : "rejected";
    const decisionNote =
      note?.trim() ||
      (decision === "approve"
        ? "Ownership confirmed by finder."
        : "Claim could not be verified from provided answers.");

    await updateDoc(doc(db, "matches", match.id), {
      status: nextStatus,
      finderDecisionNote: decisionNote,
      unlockedHandoffInstructions,
      updatedAt: Timestamp.fromDate(new Date(now)),
    });

    await createNotificationRecord(session, {
      userId: match.lostOwnerId,
      type:
        decision === "approve"
          ? "verification_approved"
          : "verification_rejected",
      title:
        decision === "approve"
          ? `Ownership Approved (${match.casePairCode})`
          : `Verification Declined (${match.casePairCode})`,
      body:
        decision === "approve"
          ? "The finder verified your ownership! Handoff instructions are now unlocked."
          : "The finder could not confirm ownership from those answers.",
      relatedMatchId: match.id,
    });

    return {
      ...match,
      status: nextStatus,
      finderDecisionNote: decisionNote,
      unlockedHandoffInstructions,
      updatedAt: now,
    };
  }

  const headers = await buildAuthHeaders(session);
  const res = await fetch("/api/sandbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      action: "finderDecision",
      matchId: match.id,
      decision,
      note,
    }),
  });
  const data = (await res.json()) as { match?: MatchRecord; error?: string };
  if (!res.ok || !data.match) {
    throw new Error(data.error || "Unable to save decision.");
  }

  await createNotificationRecord(session, {
    userId: match.lostOwnerId,
    type:
      decision === "approve" ? "verification_approved" : "verification_rejected",
    title:
      decision === "approve"
        ? `Ownership Approved (${match.casePairCode})`
        : `Verification Declined (${match.casePairCode})`,
    body:
      decision === "approve"
        ? "The finder verified your ownership! Handoff instructions are now unlocked."
        : "The finder could not confirm ownership from those answers.",
    relatedMatchId: match.id,
  });

  return data.match;
}

export async function markMatchAsRecovered(
  session: CallerSession,
  match: MatchRecord
): Promise<MatchRecord> {
  const now = new Date().toISOString();

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");

    const ts = Timestamp.fromDate(new Date(now));
    await Promise.all([
      updateDoc(doc(db, "matches", match.id), {
        status: "recovered",
        updatedAt: ts,
      }),
      updateDoc(doc(db, "reports", match.lostReportId), {
        status: "recovered",
        updatedAt: ts,
      }),
      updateDoc(doc(db, "reports", match.foundReportId), {
        status: "recovered",
        updatedAt: ts,
      }),
    ]);

    const otherUid =
      session.uid === match.foundOwnerId ? match.lostOwnerId : match.foundOwnerId;
    await createNotificationRecord(session, {
      userId: otherUid,
      type: "item_recovered",
      title: `Case Closed — Item Recovered (${match.casePairCode})`,
      body: "The item handoff has been marked as recovered!",
      relatedMatchId: match.id,
    });

    return { ...match, status: "recovered", updatedAt: now };
  }

  const headers = await buildAuthHeaders(session);
  const res = await fetch("/api/sandbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ action: "markRecovered", matchId: match.id }),
  });
  const data = (await res.json()) as { match?: MatchRecord; error?: string };
  if (!res.ok || !data.match) {
    throw new Error(data.error || "Unable to mark item as recovered.");
  }

  const otherUid =
    session.uid === match.foundOwnerId ? match.lostOwnerId : match.foundOwnerId;
  await createNotificationRecord(session, {
    userId: otherUid,
    type: "item_recovered",
    title: `Case Closed — Item Recovered (${match.casePairCode})`,
    body: "The item handoff has been marked as recovered!",
    relatedMatchId: match.id,
  });

  return data.match;
}

export async function markNotificationsRead(
  session: CallerSession,
  notificationIds: string[]
): Promise<void> {
  if (notificationIds.length === 0) return;

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return;
    await Promise.all(
      notificationIds.map((id) =>
        updateDoc(doc(db, "notifications", id), { read: true })
      )
    );
    return;
  }

  const headers = await buildAuthHeaders(session);
  await fetch("/api/sandbox", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      action: "markNotificationsRead",
      notificationIds,
    }),
  });
}

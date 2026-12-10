"use client";

/**
 * Client report intake, paginated Explore queries, Dashboard data loading,
 * and AI match scanning helpers (Firebase Firestore or Local Sandbox).
 */

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  setDoc,
  startAfter,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseDb, isFirebaseConfigured } from "@/config/firebase-client";
import type {
  ExtractedAttributes,
  ItemCategory,
  ItemReport,
  MatchRecord,
  NotificationItem,
  PrivateClue,
  PrivateVerificationData,
  ReportType,
} from "@/types";
import {
  buildFallbackExplanation,
  computeDeterministicSubScores,
  computeWeightedScore,
} from "@/utils/scoring";
import {
  formatPublicOwnerName,
  generateCaseNumber,
  sanitizeExtractedAttributes,
  sanitizeText,
} from "@/utils/validation";
import {
  type CallerSession,
  buildAuthHeaders,
  createNotificationRecord,
  normalizeMatch,
  normalizeNotification,
  normalizeReport,
} from "./shared";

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

export async function listPublicReports(maxItems = 24): Promise<ItemReport[]> {
  const page = await listPublicReportsPage(maxItems);
  return page.reports;
}

export async function listPublicReportsPage(
  pageSize = 24,
  afterCreatedAtIso?: string
): Promise<{
  reports: ItemReport[];
  hasMore: boolean;
  nextCursor: string | null;
}> {
  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return { reports: [], hasMore: false, nextCursor: null };

    const constraints = [
      orderBy("createdAt", "desc"),
      ...(afterCreatedAtIso
        ? [startAfter(Timestamp.fromDate(new Date(afterCreatedAtIso)))]
        : []),
      limit(pageSize + 1),
    ];

    const q = query(collection(db, "reports"), ...constraints);
    const snap = await getDocs(q);
    const hasMore = snap.docs.length > pageSize;
    const docs = snap.docs.slice(0, pageSize);
    const reports = docs.map((d) => normalizeReport(d.id, d.data()));
    const nextCursor =
      hasMore && reports.length > 0
        ? reports[reports.length - 1].createdAt
        : null;
    return { reports, hasMore, nextCursor };
  }

  const params = new URLSearchParams({ limit: String(pageSize) });
  if (afterCreatedAtIso) params.set("cursor", afterCreatedAtIso);

  const res = await fetch(`/api/sandbox?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) return { reports: [], hasMore: false, nextCursor: null };
  const data = (await res.json()) as {
    reports?: ItemReport[];
    hasMore?: boolean;
    nextCursor?: string | null;
  };
  return {
    reports: data.reports || [],
    hasMore: Boolean(data.hasMore),
    nextCursor: data.nextCursor || null,
  };
}

export async function getUserDashboardData(session: CallerSession): Promise<{
  reports: ItemReport[];
  matches: MatchRecord[];
  notifications: NotificationItem[];
}> {
  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return { reports: [], matches: [], notifications: [] };

    // Single-field where queries + scoped counterparty doc lookups avoid composite indexes and global scans.
    const [myReportsSnap, lostMatchesSnap, foundMatchesSnap, notifSnap] =
      await Promise.all([
        getDocs(
          query(collection(db, "reports"), where("ownerId", "==", session.uid))
        ),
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

    const reportMap = new Map<string, ItemReport>();
    for (const d of myReportsSnap.docs) {
      reportMap.set(d.id, normalizeReport(d.id, d.data()));
    }

    const referencedIds = new Set<string>();
    for (const m of matches) {
      if (m.lostReportId && !reportMap.has(m.lostReportId)) {
        referencedIds.add(m.lostReportId);
      }
      if (m.foundReportId && !reportMap.has(m.foundReportId)) {
        referencedIds.add(m.foundReportId);
      }
    }

    if (referencedIds.size > 0) {
      const counterpartySnaps = await Promise.all(
        Array.from(referencedIds).map((id) => getDoc(doc(db, "reports", id)))
      );
      for (const snap of counterpartySnaps) {
        if (snap.exists()) {
          reportMap.set(snap.id, normalizeReport(snap.id, snap.data()));
        }
      }
    }

    const reports = Array.from(reportMap.values()).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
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

async function persistMatchAndNotify(
  session: CallerSession,
  matchInput: {
    lostReportId: string;
    foundReportId: string;
    lostOwnerId: string;
    foundOwnerId: string;
    confidenceScore: number;
    subScores: MatchRecord["subScores"];
    explanation: string;
    matchingMode: MatchRecord["matchingMode"];
    verificationQuestions: string[];
  }
): Promise<MatchRecord | null> {
  const now = new Date().toISOString();
  const headers = await buildAuthHeaders(session);

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return null;

    const ownerField =
      session.uid === matchInput.lostOwnerId ? "lostOwnerId" : "foundOwnerId";
    const existingSnap = await getDocs(
      query(collection(db, "matches"), where(ownerField, "==", session.uid))
    );
    const alreadyExists = existingSnap.docs.find((d) => {
      const data = d.data() as MatchRecord;
      return (
        data.lostReportId === matchInput.lostReportId &&
        data.foundReportId === matchInput.foundReportId
      );
    });
    if (alreadyExists) {
      return normalizeMatch(alreadyExists.id, alreadyExists.data());
    }
  }

  const matchRecord: MatchRecord = {
    id: crypto.randomUUID(),
    casePairCode: `M-${Math.floor(1000 + Math.random() * 9000)}`,
    lostReportId: matchInput.lostReportId,
    foundReportId: matchInput.foundReportId,
    lostOwnerId: matchInput.lostOwnerId,
    foundOwnerId: matchInput.foundOwnerId,
    confidenceScore: matchInput.confidenceScore,
    subScores: matchInput.subScores,
    explanation: matchInput.explanation,
    matchingMode: matchInput.matchingMode,
    status: "candidate",
    verificationQuestions: matchInput.verificationQuestions || [],
    claimantAnswers: [],
    verificationAttempts: 0,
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
      await Promise.allSettled([
        updateDoc(doc(db, "reports", matchInput.lostReportId), {
          status: "matched",
          updatedAt: ts,
        }),
        updateDoc(doc(db, "reports", matchInput.foundReportId), {
          status: "matched",
          updatedAt: ts,
        }),
      ]);
    }
  } else {
    const res = await fetch("/api/sandbox", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ action: "createMatch", match: matchRecord }),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        deduplicated?: boolean;
        matchId?: string;
      };
      if (data.deduplicated && data.matchId) {
        return { ...matchRecord, id: data.matchId };
      }
    }
  }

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

  return matchRecord;
}

export async function runMatchScanForReport(
  session: CallerSession,
  report: ItemReport,
  explicitCandidates?: ItemReport[]
): Promise<MatchRecord[]> {
  const headers = await buildAuthHeaders(session);

  const matchRes = await fetch("/api/match", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      sourceReportId: report.id,
      ...(explicitCandidates
        ? { candidateReportIds: explicitCandidates.map((c) => c.id) }
        : {}),
    }),
  });

  if (!matchRes.ok) return [];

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
    const saved = await persistMatchAndNotify(session, m);
    if (saved) createdMatches.push(saved);
  }
  return createdMatches;
}

export async function claimFoundReportDirectly(
  session: CallerSession,
  foundReport: ItemReport,
  claimDetails: {
    description: string;
    locationArea: string;
    locationLandmark: string;
  }
): Promise<{ match: MatchRecord }> {
  if (foundReport.type !== "found") {
    throw new Error("Only found item listings can be claimed.");
  }
  if (foundReport.ownerId === session.uid) {
    throw new Error(
      "You cannot claim your own found report. Switch to Demo Seeker or another account to test ownership verification."
    );
  }

  const now = new Date().toISOString();
  const headers = await buildAuthHeaders(session);

  const lostReport: ItemReport = {
    id: crypto.randomUUID(),
    caseNumber: generateCaseNumber("lost"),
    type: "lost",
    ownerId: session.uid,
    ownerName: formatPublicOwnerName(session.displayName || session.email),
    title: foundReport.title,
    category: foundReport.category,
    description: claimDetails.description.trim(),
    imageUrl: null,
    extractedAttributes: {
      colors: foundReport.extractedAttributes.colors,
      material: foundReport.extractedAttributes.material,
      brandOrModel: foundReport.extractedAttributes.brandOrModel,
      distinguishingMarks: [],
      summary: claimDetails.description.trim(),
      extractionMode: "manual",
    },
    eventDate: foundReport.eventDate,
    locationArea: claimDetails.locationArea.trim() || "Approximate / Not sure",
    locationLandmark: claimDetails.locationLandmark.trim() || "",
    status: "active",
    sealedClues: null,
    verificationQuestions: [],
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");
    const nowTs = Timestamp.fromDate(new Date(now));
    await setDoc(doc(db, "reports", lostReport.id), {
      ...lostReport,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
  } else {
    const saveRes = await fetch("/api/sandbox", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ action: "createReport", report: lostReport }),
    });
    if (!saveRes.ok) {
      const errData = (await saveRes.json()) as { error?: string };
      throw new Error(errData.error || "Failed to save claim report.");
    }
  }

  const created = await runMatchScanForReport(session, lostReport, [foundReport]);
  if (created.length > 0) {
    return { match: created[0] };
  }

  const subScores = computeDeterministicSubScores(lostReport, foundReport);
  const honestScore = computeWeightedScore(subScores);
  const saved = await persistMatchAndNotify(session, {
    lostReportId: lostReport.id,
    foundReportId: foundReport.id,
    lostOwnerId: lostReport.ownerId,
    foundOwnerId: foundReport.ownerId,
    confidenceScore: honestScore,
    subScores,
    explanation: buildFallbackExplanation(lostReport, foundReport, subScores),
    matchingMode: "deterministic-fallback",
    verificationQuestions: foundReport.verificationQuestions || [],
  });

  if (!saved) {
    throw new Error("Could not initialize ownership verification match.");
  }
  return { match: saved };
}

export async function createReportAndRunMatching(
  session: CallerSession,
  input: CreateReportInput,
  options?: { onProgress?: (stage: "saving" | "matching") => void }
): Promise<{ report: ItemReport; createdMatches: MatchRecord[] }> {
  options?.onProgress?.("saving");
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
    ownerName: formatPublicOwnerName(session.displayName || session.email),
    title: sanitizeText(input.title, 200),
    category: input.category,
    description: sanitizeText(input.description, 3000),
    imageUrl: input.imageUrl,
    extractedAttributes: sanitizeExtractedAttributes(input.extractedAttributes),
    eventDate: input.eventDate,
    locationArea: sanitizeText(input.locationArea, 200),
    locationLandmark: sanitizeText(input.locationLandmark, 300),
    status: "active",
    sealedClues: null,
    verificationQuestions,
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore is unavailable.");

    const nowTs = Timestamp.fromDate(new Date(now));
    await setDoc(doc(db, "reports", report.id), {
      ...report,
      sealedClues: null,
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    if (sealedClues) {
      await setDoc(doc(db, "report_secrets", report.id), {
        reportId: report.id,
        ownerId: session.uid,
        sealedClues,
        createdAt: nowTs,
      });
    }
    if (privateData) {
      await setDoc(doc(db, "reports", report.id, "private", "verification"), {
        ...privateData,
        createdAt: nowTs,
        updatedAt: nowTs,
      });
    }
  } else {
    const saveRes = await fetch("/api/sandbox", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        action: "createReport",
        report,
        sealedClues,
        privateData,
      }),
    });
    if (!saveRes.ok) {
      const errData = (await saveRes.json()) as { error?: string };
      throw new Error(errData.error || "Failed to save report.");
    }
  }

  options?.onProgress?.("matching");
  const createdMatches = await runMatchScanForReport(session, report);
  return { report, createdMatches };
}

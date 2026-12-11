"use client";

/**
 * @module services/data-client/reports
 * Client report creation, encrypted clue sealing calls, direct claims,
 * and match creation helpers across Firebase Firestore and Local Sandbox.
 */

import {
  Timestamp,
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseDb, isFirebaseConfigured } from "@/config/firebase-client";
import { API_ENDPOINTS, FIELD_LIMITS, MEDIA_POLICY } from "@/config/limits";
import type {
  ExtractedAttributes,
  ItemCategory,
  ItemReport,
  MatchRecord,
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
  isDirectResponseReport,
  sanitizeExtractedAttributes,
  sanitizeText,
} from "@/utils/validation";
import {
  type CallerSession,
  buildAuthHeaders,
  createNotificationRecord,
  normalizeMatch,
  uploadImageFile,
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

function generateCasePairCode(): string {
  const num = Math.floor(
    MEDIA_POLICY.casePairCodeMin + Math.random() * MEDIA_POLICY.casePairCodeSpan
  );
  return `M-${num}`;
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
    customLostNotification?: { title: string; body: string };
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
    casePairCode: generateCasePairCode(),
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
    const res = await fetch(API_ENDPOINTS.sandbox, {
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
  const lostTitle =
    sanitizeText(
      matchInput.customLostNotification?.title || `Potential ${pct}% Match Found`,
      190
    ) || "Match update";
  const lostBody =
    sanitizeText(
      matchInput.customLostNotification?.body ||
        `Case ${matchRecord.casePairCode} matched your lost item report. Review explanations and start ownership verification.`,
      950
    ) || "Open this match to verify ownership.";

  if (matchRecord.lostOwnerId === matchRecord.foundOwnerId) {
    await createNotificationRecord(session, {
      userId: matchRecord.lostOwnerId,
      type: "match_found",
      title: lostTitle,
      body:
        matchInput.customLostNotification?.body ||
        `Case ${matchRecord.casePairCode} is ready. Open the match to answer verification questions and confirm recovery.`,
      relatedMatchId: matchRecord.id,
      relatedReportId: matchRecord.foundReportId,
    });
  } else {
    await Promise.all([
      createNotificationRecord(session, {
        userId: matchRecord.lostOwnerId,
        type: "match_found",
        title: lostTitle,
        body: lostBody,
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

  return matchRecord;
}

export async function runMatchScanForReport(
  session: CallerSession,
  report: ItemReport,
  explicitCandidates?: ItemReport[]
): Promise<MatchRecord[]> {
  const headers = await buildAuthHeaders(session);

  const matchRes = await fetch(API_ENDPOINTS.match, {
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

  const now = new Date().toISOString();
  const headers = await buildAuthHeaders(session);

  const lostReport: ItemReport = {
    id: crypto.randomUUID(),
    caseNumber: generateCaseNumber("lost", "CLM"),
    type: "lost",
    ownerId: session.uid,
    ownerName: formatPublicOwnerName(session.displayName || session.email),
    title: sanitizeText(foundReport.title, FIELD_LIMITS.title),
    category: foundReport.category,
    description: sanitizeText(claimDetails.description, FIELD_LIMITS.description),
    imageUrl: null,
    extractedAttributes: {
      colors: foundReport.extractedAttributes.colors,
      material: foundReport.extractedAttributes.material,
      brandOrModel: foundReport.extractedAttributes.brandOrModel,
      distinguishingMarks: [],
      summary: sanitizeText(claimDetails.description, FIELD_LIMITS.summary),
      extractionMode: "manual",
    },
    eventDate: foundReport.eventDate,
    locationArea:
      sanitizeText(claimDetails.locationArea, FIELD_LIMITS.locationArea) ||
      "Approximate / Not sure",
    locationLandmark: sanitizeText(
      claimDetails.locationLandmark,
      FIELD_LIMITS.locationLandmark
    ),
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
    const saveRes = await fetch(API_ENDPOINTS.sandbox, {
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

/**
 * Lets a finder respond directly to an existing Lost report without creating a duplicate
 * public listing: seals 2+ security questions, notifies the Lost item's owner, and opens a Match.
 */
export async function respondFoundToLostReport(
  session: CallerSession,
  lostReport: ItemReport,
  details: {
    locationArea: string;
    description: string;
    clues: PrivateClue[];
    handoffInstructions: string;
  }
): Promise<{ match: MatchRecord }> {
  if (lostReport.type !== "lost") {
    throw new Error("Found responses can only be attached to lost item reports.");
  }
  const cleanClues = (details.clues || []).filter(
    (c) => c.promptHint.trim() && c.expectedDetail.trim()
  );
  if (cleanClues.length < 2) {
    throw new Error(
      "Please add at least 2 private verification questions and expected answers."
    );
  }

  const now = new Date().toISOString();
  const reportId = crypto.randomUUID();
  const headers = await buildAuthHeaders(session);

  const sealRes = await fetch(API_ENDPOINTS.sealClues, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      clues: cleanClues,
      itemTitle: lostReport.title,
      category: lostReport.category,
    }),
  });
  const sealData = (await sealRes.json()) as {
    sealedClues?: string;
    verificationQuestions?: string[];
    error?: string;
  };
  if (!sealRes.ok || !sealData.sealedClues) {
    throw new Error(
      sealData.error || "Unable to seal private verification clues."
    );
  }

  const sealedClues = sealData.sealedClues;
  const verificationQuestions = sealData.verificationQuestions || [];
  const privateData: PrivateVerificationData = {
    ownerId: session.uid,
    clues: cleanClues,
    handoffInstructions:
      sanitizeText(details.handoffInstructions, FIELD_LIMITS.handoff) ||
      "Coordinate pickup at a well-lit public location.",
    updatedAt: now,
  };

  const foundLocation =
    sanitizeText(details.locationArea, FIELD_LIMITS.locationArea) ||
    lostReport.locationArea;
  const foundDesc = sanitizeText(details.description, FIELD_LIMITS.description);

  const responseReport: ItemReport = {
    id: reportId,
    caseNumber: generateCaseNumber("found", "RSP"),
    type: "found",
    ownerId: session.uid,
    ownerName: formatPublicOwnerName(session.displayName || session.email),
    title: sanitizeText(lostReport.title, FIELD_LIMITS.title),
    category: lostReport.category,
    description: foundDesc,
    imageUrl: lostReport.imageUrl,
    extractedAttributes: sanitizeExtractedAttributes(lostReport.extractedAttributes),
    eventDate: now,
    locationArea: foundLocation,
    locationLandmark: "",
    status: "matched",
    sealedClues: null,
    verificationQuestions,
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");
    const nowTs = Timestamp.fromDate(new Date(now));
    await setDoc(doc(db, "reports", responseReport.id), {
      ...responseReport,
      sealedClues: null,
      status: "active",
      createdAt: nowTs,
      updatedAt: nowTs,
    });
    await setDoc(doc(db, "report_secrets", responseReport.id), {
      reportId: responseReport.id,
      ownerId: session.uid,
      sealedClues,
      createdAt: nowTs,
    });
    await setDoc(
      doc(db, "reports", responseReport.id, "private", "verification"),
      {
        ...privateData,
        createdAt: nowTs,
        updatedAt: nowTs,
      }
    );
  } else {
    const saveRes = await fetch(API_ENDPOINTS.sandbox, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({
        action: "createReport",
        report: { ...responseReport, status: "active" },
        sealedClues,
        privateData,
      }),
    });
    if (!saveRes.ok) {
      const errData = (await saveRes.json()) as { error?: string };
      throw new Error(errData.error || "Failed to save found response.");
    }
  }

  const subScores = computeDeterministicSubScores(lostReport, responseReport);
  const directScore = Math.max(0.85, computeWeightedScore(subScores));
  const saved = await persistMatchAndNotify(session, {
    lostReportId: lostReport.id,
    foundReportId: responseReport.id,
    lostOwnerId: lostReport.ownerId,
    foundOwnerId: responseReport.ownerId,
    confidenceScore: directScore,
    subScores,
    explanation: `Finder responded directly to "${lostReport.title}" found near ${foundLocation} with ${verificationQuestions.length} encrypted verification question(s).`,
    matchingMode: "deterministic-fallback",
    verificationQuestions,
    customLostNotification: {
      title: `Someone Found Your "${lostReport.title}"!`,
      body: `Reported found near ${foundLocation}. Answer ${verificationQuestions.length} security questions to verify ownership and get pickup details.`,
    },
  });

  if (!saved) {
    throw new Error("Could not notify the lost-item owner.");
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
    const sealRes = await fetch(API_ENDPOINTS.sealClues, {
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
      throw new Error(
        sealData.error || "Unable to seal private verification clues."
      );
    }
    sealedClues = sealData.sealedClues;
    verificationQuestions = sealData.verificationQuestions || [];
    privateData = {
      ownerId: session.uid,
      clues,
      handoffInstructions:
        sanitizeText(input.handoffInstructions, FIELD_LIMITS.handoff) ||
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
    title: sanitizeText(input.title, FIELD_LIMITS.title),
    category: input.category,
    description: sanitizeText(input.description, FIELD_LIMITS.description),
    imageUrl: input.imageUrl,
    extractedAttributes: sanitizeExtractedAttributes(input.extractedAttributes),
    eventDate: input.eventDate,
    locationArea: sanitizeText(input.locationArea, FIELD_LIMITS.locationArea),
    locationLandmark: sanitizeText(
      input.locationLandmark,
      FIELD_LIMITS.locationLandmark
    ),
    status: "active",
    sealedClues: null,
    verificationQuestions,
    createdAt: now,
    updatedAt: now,
  };

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");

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
    const saveRes = await fetch(API_ENDPOINTS.sandbox, {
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

export function filterPublicCatalogReports(reports: ItemReport[]): ItemReport[] {
  return reports.filter((r) => !isDirectResponseReport(r) && r.status !== "recovered");
}

/**
 * Uploads an image and attaches it strictly to one specific report owned by the caller.
 */
export async function attachReportPhoto(
  session: CallerSession,
  reportId: string,
  file: File,
  extractedAttributes?: ExtractedAttributes
): Promise<{ imageUrl: string; extractedAttributes?: ExtractedAttributes }> {
  const uploaded = await uploadImageFile(session, file);
  const now = new Date().toISOString();
  const cleanAttrs = extractedAttributes
    ? sanitizeExtractedAttributes(extractedAttributes)
    : undefined;

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");
    await updateDoc(doc(db, "reports", reportId), {
      imageUrl: uploaded.url,
      ...(cleanAttrs ? { extractedAttributes: cleanAttrs } : {}),
      updatedAt: Timestamp.fromDate(new Date(now)),
    });
    return { imageUrl: uploaded.url, extractedAttributes: cleanAttrs };
  }

  const headers = await buildAuthHeaders(session);
  const res = await fetch(API_ENDPOINTS.sandbox, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      action: "updateReportImage",
      reportId,
      imageUrl: uploaded.url,
      ...(cleanAttrs ? { extractedAttributes: cleanAttrs } : {}),
    }),
  });
  const data = (await res.json()) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || "Could not attach photo to this report.");
  }
  return { imageUrl: uploaded.url, extractedAttributes: cleanAttrs };
}

"use client";

/**
 * Ownership verification and recovery handoff workflow operations:
 * fetching a match bundle, requesting verification questions, submitting answers,
 * recording finder approve/reject decisions, and marking items recovered.
 */

import { Timestamp, deleteDoc, doc, getDoc, updateDoc } from "firebase/firestore";
import { getFirebaseDb, isFirebaseConfigured } from "@/config/firebase-client";
import { API_ENDPOINTS } from "@/config/limits";
import type {
  AdvisoryEvaluation,
  ItemReport,
  MatchRecord,
  PrivateVerificationData,
} from "@/types";
import {
  type CallerSession,
  buildAuthHeaders,
  createNotificationRecord,
  normalizeMatch,
  normalizeReport,
} from "./shared";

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
  const res = await fetch(API_ENDPOINTS.sandbox, {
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

  if (questions.length === 0) {
    const qRes = await fetch(API_ENDPOINTS.verifyQuestions, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ matchId: match.id }),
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

  const res = await fetch(API_ENDPOINTS.sandbox, {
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
  _foundReport: ItemReport,
  answers: string[]
): Promise<MatchRecord> {
  const headers = await buildAuthHeaders(session);

  const evalRes = await fetch(API_ENDPOINTS.verifyEvaluate, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      matchId: match.id,
      answers,
    }),
  });

  const evalData = (await evalRes.json()) as {
    advisoryEvaluation?: AdvisoryEvaluation;
    attemptsUsed?: number;
    error?: string;
  };
  if (!evalRes.ok || !evalData.advisoryEvaluation) {
    throw new Error(evalData.error || "Failed to evaluate verification answers.");
  }

  const now = new Date().toISOString();
  const nextAttempts =
    typeof evalData.attemptsUsed === "number"
      ? evalData.attemptsUsed
      : Number(match.verificationAttempts || 0) + 1;

  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) throw new Error("Firestore unavailable.");
    await updateDoc(doc(db, "matches", match.id), {
      claimantAnswers: answers,
      verificationAttempts: nextAttempts,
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
      verificationAttempts: nextAttempts,
      advisoryEvaluation: evalData.advisoryEvaluation,
      status: "verification_submitted",
      updatedAt: now,
    };
  }

  const res = await fetch(API_ENDPOINTS.sandbox, {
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
  const res = await fetch(API_ENDPOINTS.sandbox, {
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
    await updateDoc(doc(db, "matches", match.id), {
      status: "recovered",
      updatedAt: ts,
    });
    await Promise.allSettled([
      updateDoc(doc(db, "reports", match.lostReportId), {
        status: "recovered",
        updatedAt: ts,
      }),
      updateDoc(doc(db, "reports", match.foundReportId), {
        status: "recovered",
        updatedAt: ts,
      }),
    ]);
    await Promise.allSettled([
      deleteDoc(doc(db, "report_secrets", match.foundReportId)),
      deleteDoc(doc(db, "reports", match.foundReportId, "private", "verification")),
      deleteDoc(doc(db, "reports", match.foundReportId)),
      deleteDoc(doc(db, "reports", match.lostReportId)),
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
  const res = await fetch(API_ENDPOINTS.sandbox, {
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

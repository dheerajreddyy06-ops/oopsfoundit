"use client";

/**
 * Shared client data utilities for Oops! Found It: auth header builders,
 * Firestore timestamp normalizers, media upload/analysis, and notifications.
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
import type {
  ExtractedAttributes,
  ItemCategory,
  ItemReport,
  MatchRecord,
  NotificationItem,
  NotificationType,
  UserProfile,
} from "@/types";

export interface CallerSession {
  uid: string;
  email: string;
  displayName: string;
  getIdToken: () => Promise<string | null>;
}

export function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === "string") return val;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof (val as { toDate?: () => Date }).toDate === "function") {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function normalizeReport(
  id: string,
  raw: Record<string, unknown>
): ItemReport {
  return {
    ...(raw as unknown as ItemReport),
    id,
    sealedClues: undefined,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export function normalizeMatch(
  id: string,
  raw: Record<string, unknown>
): MatchRecord {
  return {
    ...(raw as unknown as MatchRecord),
    id,
    verificationAttempts:
      typeof raw.verificationAttempts === "number" ? raw.verificationAttempts : 0,
    createdAt: toIsoString(raw.createdAt),
    updatedAt: toIsoString(raw.updatedAt),
  };
}

export function normalizeNotification(
  id: string,
  raw: Record<string, unknown>
): NotificationItem {
  return {
    ...(raw as unknown as NotificationItem),
    id,
    createdAt: toIsoString(raw.createdAt),
  };
}

export async function buildAuthHeaders(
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

export async function createNotificationRecord(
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

export async function getUnreadNotificationCount(
  session: CallerSession
): Promise<number> {
  if (isFirebaseConfigured()) {
    const db = getFirebaseDb();
    if (!db) return 0;
    const notifSnap = await getDocs(
      query(collection(db, "notifications"), where("userId", "==", session.uid))
    );
    return notifSnap.docs.filter((d) => !d.data().read).length;
  }

  const headers = await buildAuthHeaders(session);
  const res = await fetch("/api/sandbox", { headers, cache: "no-store" });
  if (!res.ok) return 0;
  const data = (await res.json()) as { notifications?: NotificationItem[] };
  return (data.notifications || []).filter((n) => !n.read).length;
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

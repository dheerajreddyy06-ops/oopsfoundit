"use client";

/**
 * Shared client data utilities for Oops! Found It: auth header builders,
 * Firestore timestamp normalizers, media upload/analysis, and notifications.
 */

import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { getFirebaseDb, isFirebaseConfigured } from "@/config/firebase-client";
import { API_ENDPOINTS, FIELD_LIMITS } from "@/config/limits";
import type {
  DetectedImageObject,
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

    const cleanName =
      (profile.displayName || "").trim().slice(0, FIELD_LIMITS.displayName) ||
      "Community Member";
    const cleanEmail = (profile.email || "").trim().slice(0, FIELD_LIMITS.email);
    const rawPhoto =
      typeof profile.photoURL === "string" ? profile.photoURL.trim() : "";
    const cleanPhoto =
      rawPhoto &&
      rawPhoto.length <= FIELD_LIMITS.mediaUrl &&
      (rawPhoto.startsWith("https://") ||
        rawPhoto.startsWith("http://") ||
        rawPhoto.startsWith("/"))
        ? rawPhoto
        : null;

    const userRef = doc(db, "users", profile.uid);
    const existing = await getDoc(userRef);

    if (existing.exists()) {
      await updateDoc(userRef, {
        displayName: cleanName,
        email: cleanEmail,
        photoURL: cleanPhoto,
        isDemo: Boolean(profile.isDemo),
        updatedAt: Timestamp.now(),
      });
    } else {
      const createdDate = new Date(profile.createdAt);
      await setDoc(userRef, {
        uid: profile.uid,
        displayName: cleanName,
        email: cleanEmail,
        photoURL: cleanPhoto,
        isDemo: Boolean(profile.isDemo),
        createdAt: Timestamp.fromDate(
          Number.isNaN(createdDate.getTime()) ? new Date() : createdDate
        ),
        updatedAt: Timestamp.now(),
      });
    }
    return;
  }

  const headers = await buildAuthHeaders(session);
  await fetch(API_ENDPOINTS.sandbox, {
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

  const res = await fetch(API_ENDPOINTS.upload, {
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
  imageUrl: string,
  inlinePayload?: { base64Data: string; mimeType: string }
): Promise<{
  suggestedCategory: ItemCategory;
  suggestedTitle: string;
  suggestedDescription: string;
  attributes: ExtractedAttributes;
  detectedObjects: DetectedImageObject[];
  fallbackReason?: string;
  diagnosticCode?: string;
}> {
  const headers = await buildAuthHeaders(session);
  const res = await fetch(API_ENDPOINTS.analyzeImage, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      imageUrl,
      ...(inlinePayload
        ? { base64Data: inlinePayload.base64Data, mimeType: inlinePayload.mimeType }
        : {}),
    }),
  });
  const data = (await res.json()) as {
    suggestedCategory?: ItemCategory;
    suggestedTitle?: string;
    suggestedDescription?: string;
    attributes?: ExtractedAttributes;
    detectedObjects?: DetectedImageObject[];
    fallbackReason?: string;
    diagnosticCode?: string;
    error?: string;
  };
  if (!res.ok || !data.attributes) {
    throw new Error(data.error || "Image analysis failed.");
  }
  return {
    suggestedCategory: data.suggestedCategory || "Other",
    suggestedTitle: data.suggestedTitle || "",
    suggestedDescription: data.suggestedDescription || "",
    attributes: data.attributes,
    detectedObjects: Array.isArray(data.detectedObjects) ? data.detectedObjects : [],
    fallbackReason: data.fallbackReason,
    diagnosticCode: data.diagnosticCode,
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
  await fetch(API_ENDPOINTS.sandbox, {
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
  const res = await fetch(API_ENDPOINTS.sandbox, { headers, cache: "no-store" });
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
  await fetch(API_ENDPOINTS.sandbox, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify({
      action: "markNotificationsRead",
      notificationIds,
    }),
  });
}

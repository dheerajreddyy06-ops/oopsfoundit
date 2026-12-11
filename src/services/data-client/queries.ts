"use client";

/**
 * @module services/data-client/queries
 * Paginated community ledger and caller-scoped dashboard loaders
 * across Firebase Firestore and Local Sandbox backends.
 */

import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
} from "firebase/firestore";
import { getFirebaseDb, isFirebaseConfigured } from "@/config/firebase-client";
import { API_ENDPOINTS, PAGINATION } from "@/config/limits";
import type { ItemReport, MatchRecord, NotificationItem } from "@/types";
import {
  compareReportsByLatestListing,
  isDirectResponseReport,
} from "@/utils/validation";
import {
  type CallerSession,
  buildAuthHeaders,
  normalizeMatch,
  normalizeNotification,
  normalizeReport,
} from "./shared";

export async function listPublicReports(
  maxItems = PAGINATION.explorePageSize
): Promise<ItemReport[]> {
  const page = await listPublicReportsPage(maxItems);
  return page.reports;
}

export async function listPublicReportsPage(
  pageSize = PAGINATION.explorePageSize,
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
    const reports = docs
      .map((d) => normalizeReport(d.id, d.data()))
      .filter((r) => r.status !== "recovered" && !isDirectResponseReport(r))
      .sort(compareReportsByLatestListing);
    const nextCursor =
      hasMore && reports.length > 0
        ? reports[reports.length - 1].createdAt
        : null;
    return { reports, hasMore, nextCursor };
  }

  const params = new URLSearchParams({ limit: String(pageSize) });
  if (afterCreatedAtIso) params.set("cursor", afterCreatedAtIso);

  const res = await fetch(`${API_ENDPOINTS.sandbox}?${params.toString()}`, {
    cache: "no-store",
  });
  if (!res.ok) return { reports: [], hasMore: false, nextCursor: null };
  const data = (await res.json()) as {
    reports?: ItemReport[];
    hasMore?: boolean;
    nextCursor?: string | null;
  };
  return {
    reports: (data.reports || [])
      .filter((r) => r.status !== "recovered" && !isDirectResponseReport(r))
      .slice()
      .sort(compareReportsByLatestListing),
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
    const staleRecoveredIds: string[] = [];
    for (const d of myReportsSnap.docs) {
      const rep = normalizeReport(d.id, d.data());
      if (rep.status === "recovered") {
        staleRecoveredIds.push(rep.id);
      } else {
        reportMap.set(d.id, rep);
      }
    }
    if (staleRecoveredIds.length > 0) {
      void Promise.allSettled(
        staleRecoveredIds.flatMap((id) => [
          deleteDoc(doc(db, "report_secrets", id)),
          deleteDoc(doc(db, "reports", id, "private", "verification")),
          deleteDoc(doc(db, "reports", id)),
        ])
      );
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

    const reports = Array.from(reportMap.values()).sort(compareReportsByLatestListing);

    const notifications = notifSnap.docs
      .map((d) => normalizeNotification(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return { reports, matches, notifications };
  }

  const headers = await buildAuthHeaders(session);
  const res = await fetch(API_ENDPOINTS.sandbox, { headers, cache: "no-store" });
  if (!res.ok) return { reports: [], matches: [], notifications: [] };
  const data = (await res.json()) as {
    reports?: ItemReport[];
    matches?: MatchRecord[];
    notifications?: NotificationItem[];
  };
  return {
    reports: (data.reports || []).slice().sort(compareReportsByLatestListing),
    matches: data.matches || [],
    notifications: data.notifications || [],
  };
}

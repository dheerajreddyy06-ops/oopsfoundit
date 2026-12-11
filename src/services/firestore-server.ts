/**
 * Authoritative server-side Firestore REST and Local Sandbox loaders for API routes.
 * Enforces ownership, match participant checks, and attempt limits using caller credentials.
 */
import { EXTERNAL_ENDPOINTS, PAGINATION, SECURITY_LIMITS } from "@/config/limits";
import type { VerifiedCaller } from "@/services/auth-verify";
import { readLocalDb } from "@/services/local-store";
import type { ItemReport, MatchRecord, ReportSecretRecord } from "@/types";
import { isDirectResponseReport } from "@/utils/validation";

export const MAX_VERIFICATION_ATTEMPTS = SECURITY_LIMITS.maxVerificationAttempts;

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
}

interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
}

function getFirestoreBaseUrl(): string | null {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  if (!projectId) return null;
  return `${EXTERNAL_ENDPOINTS.firestoreBasePrefix}${projectId}/databases/(default)/documents`;
}

export function decodeFirestoreValue(val: FirestoreValue | undefined): unknown {
  if (!val) return undefined;
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("timestampValue" in val) return val.timestampValue;
  if ("nullValue" in val) return null;
  if ("arrayValue" in val) {
    const values = val.arrayValue?.values;
    return Array.isArray(values) ? values.map((v) => decodeFirestoreValue(v)) : [];
  }
  if ("mapValue" in val) {
    const fields = val.mapValue?.fields;
    if (!fields) return {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function decodeFirestoreDoc<T>(docJson: FirestoreDocument): T | null {
  if (!docJson || !docJson.fields) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(docJson.fields)) {
    out[k] = decodeFirestoreValue(v);
  }
  if (!out.id && docJson.name) {
    const segments = docJson.name.split("/");
    out.id = segments[segments.length - 1] || "";
  }
  return out as T;
}

async function fetchFirestoreDoc<T>(
  caller: VerifiedCaller,
  collectionPath: string,
  docId: string
): Promise<T | null> {
  const baseUrl = getFirestoreBaseUrl();
  if (!baseUrl || !caller.rawToken) return null;

  const safeId = encodeURIComponent(docId);
  const res = await fetch(`${baseUrl}/${collectionPath}/${safeId}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${caller.rawToken}`,
    },
    cache: "no-store",
  });

  if (res.status === 404 || res.status === 403 || res.status === 401) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`Firestore read error (${res.status}) for ${collectionPath}.`);
  }

  const json = (await res.json()) as FirestoreDocument;
  return decodeFirestoreDoc<T>(json);
}

async function runFirestoreSingleEqualityQuery<T>(
  caller: VerifiedCaller,
  collectionId: string,
  fieldPath: string,
  value: string,
  limit = PAGINATION.firestoreQueryLimit
): Promise<T[]> {
  const baseUrl = getFirestoreBaseUrl();
  if (!baseUrl || !caller.rawToken) return [];

  const res = await fetch(`${baseUrl}:runQuery`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${caller.rawToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: "EQUAL",
            value: { stringValue: value },
          },
        },
        limit,
      },
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Firestore query error (${res.status}) for ${collectionId}.`);
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreDocument }>;
  const results: T[] = [];
  for (const row of rows) {
    if (row.document) {
      const decoded = decodeFirestoreDoc<T>(row.document);
      if (decoded) results.push(decoded);
    }
  }
  return results;
}

export async function fetchAuthoritativeReport(
  caller: VerifiedCaller,
  reportId: string
): Promise<ItemReport | null> {
  if (!reportId.trim()) return null;
  if (caller.mode === "sandbox") {
    const db = await readLocalDb();
    return db.reports[reportId] || null;
  }
  return fetchFirestoreDoc<ItemReport>(caller, "reports", reportId);
}

export async function fetchAuthoritativeCandidates(
  caller: VerifiedCaller,
  oppositeType: "lost" | "found",
  explicitIds?: string[]
): Promise<ItemReport[]> {
  const cleanExplicit = Array.isArray(explicitIds)
    ? Array.from(
        new Set(
          explicitIds
            .filter((id): id is string => typeof id === "string" && id.trim().length > 0)
            .slice(0, PAGINATION.maxCandidateIds)
        )
      )
    : [];

  if (caller.mode === "sandbox") {
    const db = await readLocalDb();
    if (cleanExplicit.length > 0) {
      return cleanExplicit
        .map((id) => db.reports[id])
        .filter((r): r is ItemReport => Boolean(r && r.type === oppositeType && r.status !== "recovered"));
    }
    return Object.values(db.reports).filter(
      (r) =>
        r.type === oppositeType &&
        r.status !== "recovered" &&
        !isDirectResponseReport(r)
    );
  }

  if (cleanExplicit.length > 0) {
    const docs = await Promise.all(
      cleanExplicit.map((id) => fetchFirestoreDoc<ItemReport>(caller, "reports", id))
    );
    return docs.filter(
      (r): r is ItemReport => Boolean(r && r.type === oppositeType && r.status !== "recovered")
    );
  }

  const allOpposite = await runFirestoreSingleEqualityQuery<ItemReport>(
    caller,
    "reports",
    "type",
    oppositeType,
    PAGINATION.firestoreQueryLimit
  );
  return allOpposite.filter(
    (r) => r.status !== "recovered" && !isDirectResponseReport(r)
  );
}

export async function fetchCallerExistingMatchPairs(
  caller: VerifiedCaller
): Promise<Set<string>> {
  const pairs = new Set<string>();

  if (caller.mode === "sandbox") {
    const db = await readLocalDb();
    for (const m of Object.values(db.matches)) {
      if (m.lostOwnerId === caller.uid || m.foundOwnerId === caller.uid) {
        pairs.add(`${m.lostReportId}::${m.foundReportId}`);
      }
    }
    return pairs;
  }

  const [asLost, asFound] = await Promise.all([
    runFirestoreSingleEqualityQuery<MatchRecord>(
      caller,
      "matches",
      "lostOwnerId",
      caller.uid,
      PAGINATION.maxSandboxListLimit
    ),
    runFirestoreSingleEqualityQuery<MatchRecord>(
      caller,
      "matches",
      "foundOwnerId",
      caller.uid,
      PAGINATION.maxSandboxListLimit
    ),
  ]);

  for (const m of [...asLost, ...asFound]) {
    if (m.lostReportId && m.foundReportId) {
      pairs.add(`${m.lostReportId}::${m.foundReportId}`);
    }
  }
  return pairs;
}

export async function fetchAuthoritativeMatch(
  caller: VerifiedCaller,
  matchId: string
): Promise<MatchRecord | null> {
  if (!matchId.trim()) return null;
  if (caller.mode === "sandbox") {
    const db = await readLocalDb();
    const match = db.matches[matchId] || null;
    if (!match) return null;
    if (match.lostOwnerId !== caller.uid && match.foundOwnerId !== caller.uid) {
      return null;
    }
    return match;
  }

  const match = await fetchFirestoreDoc<MatchRecord>(caller, "matches", matchId);
  if (!match) return null;
  if (match.lostOwnerId !== caller.uid && match.foundOwnerId !== caller.uid) {
    return null;
  }
  return match;
}

export async function fetchSealedCluesForReport(
  caller: VerifiedCaller,
  foundReportId: string,
  legacyFallbackReport?: ItemReport | null
): Promise<string | null> {
  if (!foundReportId.trim()) return null;

  if (caller.mode === "sandbox") {
    const db = await readLocalDb();
    return (
      db.reportSecrets[foundReportId]?.sealedClues ||
      legacyFallbackReport?.sealedClues ||
      db.reports[foundReportId]?.sealedClues ||
      null
    );
  }

  const secretDoc = await fetchFirestoreDoc<ReportSecretRecord>(
    caller,
    "report_secrets",
    foundReportId
  );
  if (secretDoc?.sealedClues) {
    return secretDoc.sealedClues;
  }
  return legacyFallbackReport?.sealedClues || null;
}

/**
 * Server-side caller authentication for API routes: verifies Firebase ID tokens
 * via Google RS256 public keys (no Admin secret required) or gated Demo Sandbox headers.
 */
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import {
  EXTERNAL_ENDPOINTS,
  FIELD_LIMITS,
  SECURITY_LIMITS,
} from "@/config/limits";
import { isValidSandboxUid } from "@/utils/api-security";

export interface VerifiedCaller {
  uid: string;
  email: string;
  name: string;
  mode: "firebase" | "sandbox";
  rawToken?: string;
}

interface CertCache {
  certs: Record<string, string>;
  expiresAt: number;
}

let certCache: CertCache | null = null;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }

  const res = await fetch(EXTERNAL_ENDPOINTS.firebaseCertsUrl, {
    cache: "no-store",
    signal: AbortSignal.timeout(SECURITY_LIMITS.mediaFetchTimeoutMs),
  });
  if (!res.ok) {
    throw new Error("Unable to fetch Firebase public signing certificates.");
  }
  const certs = (await res.json()) as Record<string, string>;
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeMs = maxAgeMatch
    ? Number(maxAgeMatch[1]) * SECURITY_LIMITS.msPerSecond
    : SECURITY_LIMITS.defaultCertCacheMs;

  certCache = {
    certs,
    expiresAt: Date.now() + maxAgeMs,
  };
  return certs;
}

function decodeBase64UrlJson<T>(segment: string): T {
  const json = Buffer.from(segment, "base64url").toString("utf8");
  return JSON.parse(json) as T;
}

async function verifyFirebaseIdToken(
  token: string,
  projectId: string
): Promise<VerifiedCaller | null> {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  try {
    const [headerB64, payloadB64, signatureB64] = parts;
    const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
    const payload = decodeBase64UrlJson<{
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      auth_time?: number;
      email?: string;
      name?: string;
    }>(payloadB64);

    if (header.alg !== "RS256" || !header.kid) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `${EXTERNAL_ENDPOINTS.firebaseIssuerPrefix}${projectId}`) {
      return null;
    }
    if (
      !payload.sub ||
      typeof payload.sub !== "string" ||
      payload.sub.trim() !== payload.sub ||
      payload.sub.length > FIELD_LIMITS.maxUidLength
    ) {
      return null;
    }

    const nowSec = Math.floor(Date.now() / SECURITY_LIMITS.msPerSecond);
    if (!payload.exp || payload.exp <= nowSec) return null;
    if (
      typeof payload.iat === "number" &&
      payload.iat > nowSec + SECURITY_LIMITS.jwtClockSkewSec
    ) {
      return null;
    }
    if (
      typeof payload.auth_time === "number" &&
      payload.auth_time > nowSec + SECURITY_LIMITS.jwtClockSkewSec
    ) {
      return null;
    }

    const certs = await getGooglePublicCerts();
    const pem = certs[header.kid];
    if (!pem) return null;

    const verifier = crypto.createVerify("RSA-SHA256");
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();

    const isValid = verifier.verify(pem, Buffer.from(signatureB64, "base64url"));
    if (!isValid) return null;

    return {
      uid: payload.sub,
      email: payload.email || "",
      name: payload.name || payload.email?.split("@")[0] || "Community User",
      mode: "firebase",
    };
  } catch {
    return null;
  }
}

export function isServerFirebaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim());
}

/**
 * Verifies the caller on server Route Handlers.
 * - When Firebase is configured: strictly verifies the Firebase ID Token JWT signature & claims.
 * - When Firebase is not yet configured (Local Sandbox Mode) & demo accounts are enabled:
 *   accepts the explicit sandbox session headers (`x-sandbox-uid`) so all ownership checks remain enforced.
 */
export async function verifyRequestCaller(
  req: NextRequest
): Promise<VerifiedCaller | null> {
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.trim();
  const authHeader = req.headers.get("authorization") || "";
  const bearerToken = authHeader.startsWith("Bearer ")
    ? authHeader.slice(FIELD_LIMITS.bearerPrefixLength).trim()
    : "";

  if (projectId) {
    if (!bearerToken) return null;
    const caller = await verifyFirebaseIdToken(bearerToken, projectId);
    if (!caller) return null;
    return { ...caller, rawToken: bearerToken };
  }

  // Local Sandbox Mode when Firebase is not yet configured
  const demoEnabled = process.env.ENABLE_DEMO_ACCOUNTS !== "false";
  if (!demoEnabled) return null;

  const sandboxUid = req.headers.get("x-sandbox-uid")?.trim();
  if (!sandboxUid || !isValidSandboxUid(sandboxUid)) return null;

  return {
    uid: sandboxUid,
    email: req.headers.get("x-sandbox-email")?.trim() || `${sandboxUid}@sandbox.local`,
    name: req.headers.get("x-sandbox-name")?.trim() || "Sandbox User",
    mode: "sandbox",
  };
}

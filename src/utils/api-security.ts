/**
 * Shared security helpers for API route handlers: CSRF/Same-Origin validation,
 * sandbox identifier sanitization, and safe internal error redaction.
 */
import crypto from "node:crypto";
import { SECURITY_LIMITS } from "@/config/limits";
import { logApiEvent } from "@/utils/logger";

const SAFE_SANDBOX_UID_RE = /^[a-zA-Z0-9._:-]{3,64}$/;
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function isValidSandboxUid(uid: string): boolean {
  const trimmed = uid.trim();
  if (!trimmed || trimmed.length > SECURITY_LIMITS.sandboxUidMaxLength) {
    return false;
  }
  if (trimmed.includes("..") || trimmed.includes("/") || trimmed.includes("\\")) {
    return false;
  }
  return SAFE_SANDBOX_UID_RE.test(trimmed);
}

function normalizeHost(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  return rawHost.split(",")[0]?.trim().toLowerCase() || "";
}

function getAllowedExtraOrigins(): Set<string> {
  const raw =
    (typeof process !== "undefined" && process.env?.ALLOWED_ORIGINS) || "";
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
  );
}

export interface OriginCheckInput {
  method?: string;
  originHeader?: string | null;
  secFetchSite?: string | null;
  hostHeader?: string | null;
  forwardedHostHeader?: string | null;
  requestUrl?: string;
}

export function validateSameOrigin(
  input: OriginCheckInput
): { ok: true } | { ok: false; status: 403; error: string } {
  const method = (input.method || "GET").toUpperCase();
  if (SAFE_METHODS.has(method)) {
    return { ok: true };
  }

  const fetchSite = input.secFetchSite?.trim().toLowerCase();
  if (fetchSite === "cross-site") {
    return {
      ok: false,
      status: 403,
      error: "Cross-site state-changing request rejected.",
    };
  }

  const origin = input.originHeader?.trim();
  if (!origin) {
    // Non-browser clients using Bearer auth or same-process tests omit Origin
    return { ok: true };
  }
  if (origin.toLowerCase() === "null") {
    return {
      ok: false,
      status: 403,
      error: "Opaque request origin rejected.",
    };
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    return {
      ok: false,
      status: 403,
      error: "Malformed Origin header rejected.",
    };
  }

  const allowedExtras = getAllowedExtraOrigins();
  if (allowedExtras.has(parsedOrigin.origin.toLowerCase())) {
    return { ok: true };
  }

  const originHost = parsedOrigin.host.toLowerCase();
  const candidates = new Set<string>();

  const fwdHost = normalizeHost(input.forwardedHostHeader);
  if (fwdHost) candidates.add(fwdHost);

  const host = normalizeHost(input.hostHeader);
  if (host) candidates.add(host);

  if (input.requestUrl) {
    try {
      candidates.add(new URL(input.requestUrl).host.toLowerCase());
    } catch {
      // Ignore unparseable request URL fallback
    }
  }

  if (candidates.size > 0 && candidates.has(originHost)) {
    return { ok: true };
  }

  return {
    ok: false,
    status: 403,
    error: "Cross-origin state-changing request rejected.",
  };
}

export function validateSameOriginRequest(req: {
  method?: string;
  headers: Headers;
  url?: string;
}): { ok: true } | { ok: false; status: 403; error: string } {
  return validateSameOrigin({
    method: req.method,
    originHeader: req.headers.get("origin"),
    secFetchSite: req.headers.get("sec-fetch-site"),
    hostHeader: req.headers.get("host"),
    forwardedHostHeader: req.headers.get("x-forwarded-host"),
    requestUrl: req.url,
  });
}

export const NO_STORE_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

export function noStoreInit(
  status = 200,
  extraHeaders?: Record<string, string>
): { status: number; headers: Record<string, string> } {
  return {
    status,
    headers: extraHeaders
      ? { ...NO_STORE_HEADERS, ...extraHeaders }
      : { ...NO_STORE_HEADERS },
  };
}

export function generateRequestId(): string {
  return crypto.randomUUID();
}

export function createSafeErrorBody(params: {
  route: string;
  requestId: string;
  uid?: string | null;
  startedAt: number;
  errorCode: string;
  publicMessage: string;
  status?: number;
}): { body: { error: string; requestId: string }; status: number } {
  const status = params.status ?? 500;
  logApiEvent({
    route: params.route,
    requestId: params.requestId,
    uid: params.uid,
    status,
    latencyMs: Date.now() - params.startedAt,
    meta: { errorCode: params.errorCode },
  });
  return {
    body: {
      error: params.publicMessage,
      requestId: params.requestId,
    },
    status,
  };
}

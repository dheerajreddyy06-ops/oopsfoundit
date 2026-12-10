import crypto from "node:crypto";

export interface ApiLogEvent {
  route: string;
  requestId: string;
  uid?: string | null;
  status: number;
  latencyMs: number;
  mode?: string;
  meta?: Record<string, string | number | boolean | null>;
}

function hashUid(uid: string | null | undefined): string {
  if (!uid) return "anon";
  return crypto.createHash("sha256").update(uid).digest("hex").slice(0, 8);
}

/**
 * Emits structured JSON observability logs without PII, clues, or answer contents.
 */
export function logApiEvent(event: ApiLogEvent): void {
  const payload = {
    ts: new Date().toISOString(),
    route: event.route,
    requestId: event.requestId,
    uidHash: hashUid(event.uid),
    status: event.status,
    latencyMs: Math.round(event.latencyMs),
    ...(event.mode ? { mode: event.mode } : {}),
    ...(event.meta ? { meta: event.meta } : {}),
  };

  const line = JSON.stringify(payload);
  if (event.status >= 400) {
    console.warn(line);
  } else {
    console.info(line);
  }
}

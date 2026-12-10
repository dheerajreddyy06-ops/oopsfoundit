import crypto from "node:crypto";
import { SECURITY_LIMITS } from "@/config/limits";
import type { PrivateClue } from "@/types";

/**
 * Derives a 32-byte AES-256 key from VERIFICATION_SECRET (required in production runtime)
 * or an ephemeral process-scoped secret during local development/test runs.
 */
let ephemeralSecret: Buffer | null = null;

function getEncryptionKey(): Buffer {
  const raw = process.env.VERIFICATION_SECRET?.trim();
  if (raw && raw.length >= SECURITY_LIMITS.minVerificationSecretLength) {
    return crypto.createHash("sha256").update(raw).digest();
  }
  const isProdRuntime =
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build";
  if (isProdRuntime) {
    throw new Error(
      `VERIFICATION_SECRET must be at least ${SECURITY_LIMITS.minVerificationSecretLength} characters in production.`
    );
  }
  if (!ephemeralSecret) {
    ephemeralSecret = crypto.randomBytes(32);
  }
  return ephemeralSecret;
}

/**
 * Encrypts finder private clues with AES-256-GCM so they can be stored safely
 * for server-side verification without exposing answers to any client.
 */
export function sealClues(clues: PrivateClue[]): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const payload = JSON.stringify(clues);
  const encrypted = Buffer.concat([cipher.update(payload, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

export function unsealClues(sealed: string): PrivateClue[] {
  if (!sealed || !sealed.includes(".")) return [];
  const parts = sealed.split(".");
  if (parts.length !== 3) return [];
  try {
    const [ivB64, tagB64, dataB64] = parts;
    const key = getEncryptionKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(decrypted);
    if (!Array.isArray(parsed)) return [];
    const isValid = parsed.every(
      (c) =>
        c !== null &&
        typeof c === "object" &&
        typeof (c as PrivateClue).promptHint === "string" &&
        typeof (c as PrivateClue).expectedDetail === "string"
    );
    return isValid ? (parsed as PrivateClue[]) : [];
  } catch {
    return [];
  }
}

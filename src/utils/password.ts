import crypto from "node:crypto";
import { FIELD_LIMITS, SECURITY_LIMITS } from "@/config/limits";

const SCRYPT_PREFIX = "scrypt";

/**
 * Hashes a user password with a unique random salt using Node's scrypt KDF.
 * Stored format: scrypt:<saltHex>:<derivedKeyHex>
 */
export function hashPasswordScrypt(password: string): string {
  if (
    typeof password !== "string" ||
    password.length < FIELD_LIMITS.minPasswordLength
  ) {
    throw new Error(
      `Password must be at least ${FIELD_LIMITS.minPasswordLength} characters.`
    );
  }
  const salt = crypto
    .randomBytes(SECURITY_LIMITS.scryptSaltBytes)
    .toString("hex");
  const derived = crypto
    .scryptSync(password, salt, SECURITY_LIMITS.scryptKeyBytes)
    .toString("hex");
  return `${SCRYPT_PREFIX}:${salt}:${derived}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using constant-time comparison.
 */
export function verifyPasswordScrypt(
  password: string,
  storedHash: string | undefined
): boolean {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }
  const parts = storedHash.split(":");
  if (parts.length !== 3 || parts[0] !== SCRYPT_PREFIX) {
    return false;
  }

  const expectedHexLen = SECURITY_LIMITS.scryptKeyBytes * 2;
  const [, salt, expectedHex] = parts;
  if (
    !salt ||
    !expectedHex ||
    expectedHex.length !== expectedHexLen ||
    !/^[0-9a-f]+$/i.test(expectedHex)
  ) {
    return false;
  }

  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (expectedBuf.length !== SECURITY_LIMITS.scryptKeyBytes) return false;
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

import crypto from "node:crypto";

const SCRYPT_PREFIX = "scrypt";

/**
 * Hashes a user password with a unique 16-byte random salt using Node's scrypt KDF.
 * Stored format: scrypt:<saltHex>:<derivedKeyHex>
 */
export function hashPasswordScrypt(password: string): string {
  if (typeof password !== "string" || password.length < 6) {
    throw new Error("Password must be at least 6 characters.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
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

  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex || !/^[0-9a-f]{128}$/i.test(expectedHex)) {
    return false;
  }

  try {
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (expectedBuf.length !== 64) return false;
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length);
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

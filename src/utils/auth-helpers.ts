/**
 * Pure authentication helpers shared by AuthProvider and tests:
 * safe JSON response parsing, user-friendly Firebase Auth error mapping,
 * and WebCrypto PBKDF2 secret derivation for ephemeral demo sessions.
 */

import { SECURITY_LIMITS } from "@/config/limits";

export async function parseJsonSafe<T>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return text ? (JSON.parse(text) as T) : ({} as T);
  } catch {
    return {} as T;
  }
}

export function formatAuthError(err: unknown): Error {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code || "")
      : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return new Error(
        "Incorrect email or password. Double-check your details or switch to Create account."
      );
    case "auth/email-already-in-use":
      return new Error(
        "An account with this email already exists. Switch to Sign in instead."
      );
    case "auth/invalid-email":
      return new Error("Please enter a valid email address.");
    case "auth/weak-password":
      return new Error("Password must be at least 6 characters.");
    case "auth/popup-closed-by-user":
      return new Error(
        "Google sign-in popup was closed before completing. Please try again."
      );
    case "auth/unauthorized-domain":
      return new Error(
        "This domain is not yet authorized in Firebase Authentication settings."
      );
    case "auth/too-many-requests":
      return new Error(
        "Too many sign-in attempts. Please wait a moment and try again."
      );
    case "auth/operation-not-allowed":
      return new Error(
        "This sign-in method is not enabled in Firebase Authentication."
      );
    default:
      if (err instanceof Error) return err;
      return new Error("Authentication failed. Please try again.");
  }
}

export async function deriveDemoSecret(
  saltHex: string,
  persona: "seeker" | "finder"
): Promise<string> {
  const origin =
    typeof globalThis !== "undefined" &&
    "window" in globalThis &&
    globalThis.window?.location?.origin
      ? globalThis.window.location.origin
      : "oops-found-it";

  const subtle =
    typeof globalThis !== "undefined" ? globalThis.crypto?.subtle : undefined;

  if (subtle) {
    const keyMaterial = await subtle.importKey(
      "raw",
      new TextEncoder().encode(`${saltHex}:${persona}:${origin}`),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const bits = await subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: new TextEncoder().encode(`oops-found-it:${saltHex}`),
        iterations: SECURITY_LIMITS.pbkdf2Iterations,
        hash: "SHA-256",
      },
      keyMaterial,
      256
    );
    return Array.from(new Uint8Array(bits))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Deterministic fallback when WebCrypto subtle is unavailable
  const seed = `${saltHex}:${persona}:${origin}`;
  const out = new Uint8Array(32);
  for (let i = 0; i < seed.length; i++) {
    out[i % 32] = (out[i % 32] * 31 + seed.charCodeAt(i)) & 0xff;
  }
  return Array.from(out)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * @module services/demo-session
 * Encapsulates Firebase & Local Sandbox demo persona provisioning and credential
 * derivation so AuthProvider stays lean and persona switching stays deterministic.
 */
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  updateProfile,
  type Auth,
  type User,
} from "firebase/auth";
import { getDemoIdentity, type DemoPersona } from "@/config/demo";
import { getFirebaseAuth } from "@/config/firebase-client";
import { API_ENDPOINTS } from "@/config/limits";
import { upsertUserProfile, type CallerSession } from "@/services/data-client";
import {
  deriveDemoSecret,
  formatAuthError,
  parseJsonSafe,
} from "@/utils/auth-helpers";

export interface AuthenticatedPersonaResult {
  uid: string;
  email: string;
  displayName: string;
  isDemo: true;
  demoPersona: DemoPersona;
  firebaseUser: User | null;
}

const LEGACY_DEMO_CREDS_PREFIX = "lfd_demo_ephemeral_v1_";
const DEMO_SEED_PREFIX = "lfd_demo_seed_v2_";
export const SANDBOX_STORAGE_KEY = "lfd_sandbox_user_v1";

interface StoredDemoSeed {
  uid?: string;
  email?: string;
  salt?: string;
}

const INVALID_SEED_ERROR_CODES = new Set([
  "auth/invalid-credential",
  "auth/wrong-password",
  "auth/user-not-found",
  "auth/invalid-email",
  "auth/user-disabled",
]);

/**
 * Returns the cached UID for the specified Demo Persona in the current browser,
 * if one has already been provisioned (or fixed UID in Sandbox mode).
 */
export function getKnownDemoPersonaUid(
  persona: DemoPersona,
  isFirebaseMode: boolean
): string | null {
  if (!isFirebaseMode) {
    return getDemoIdentity(persona).uid;
  }
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${DEMO_SEED_PREFIX}${persona}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDemoSeed;
    return typeof parsed.uid === "string" && parsed.uid ? parsed.uid : null;
  } catch {
    return null;
  }
}

function createDemoSessionHandle(
  uid: string,
  email: string,
  displayName: string,
  fbUser: User | null
): CallerSession {
  return {
    uid,
    email,
    displayName,
    getIdToken: async () => (fbUser ? fbUser.getIdToken() : null),
  };
}

async function signInExistingFirebaseSeed(
  auth: Auth,
  persona: DemoPersona,
  seedKey: string,
  fallbackDisplayName: string
): Promise<AuthenticatedPersonaResult | null> {
  const seedRaw = window.localStorage.getItem(seedKey);
  if (!seedRaw) return null;

  let parsed: StoredDemoSeed;
  try {
    parsed = JSON.parse(seedRaw) as StoredDemoSeed;
  } catch {
    window.localStorage.removeItem(seedKey);
    return null;
  }

  if (!parsed.email || !parsed.salt) {
    window.localStorage.removeItem(seedKey);
    return null;
  }

  try {
    const derivedPass = await deriveDemoSecret(parsed.salt, persona);
    const cred = await signInWithEmailAndPassword(auth, parsed.email, derivedPass);
    if (parsed.uid !== cred.user.uid) {
      window.localStorage.setItem(
        seedKey,
        JSON.stringify({
          uid: cred.user.uid,
          email: parsed.email,
          salt: parsed.salt,
        })
      );
    }
    if (cred.user.displayName !== fallbackDisplayName) {
      updateProfile(cred.user, { displayName: fallbackDisplayName }).catch(() => {});
    }
    return {
      uid: cred.user.uid,
      email: parsed.email,
      displayName: fallbackDisplayName,
      isDemo: true,
      demoPersona: persona,
      firebaseUser: cred.user,
    };
  } catch (err) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code || "")
        : "";
    if (INVALID_SEED_ERROR_CODES.has(code)) {
      window.localStorage.removeItem(seedKey);
      return null;
    }
    throw formatAuthError(err);
  }
}

async function provisionFirebaseDemoPersona(
  persona: DemoPersona
): Promise<AuthenticatedPersonaResult> {
  const auth = getFirebaseAuth();
  if (!auth) throw new Error("Firebase Auth unavailable.");

  const identity = getDemoIdentity(persona);
  window.localStorage.removeItem(`${LEGACY_DEMO_CREDS_PREFIX}${persona}`);
  const seedKey = `${DEMO_SEED_PREFIX}${persona}`;

  const existing = await signInExistingFirebaseSeed(
    auth,
    persona,
    seedKey,
    identity.displayName
  );
  if (existing) return existing;

  const randSuffix = crypto.randomUUID().slice(0, 8);
  const ephemeralEmail = `demo.${persona}.${randSuffix}@casefile-demo.local`;
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const salt = Array.from(saltBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  try {
    const derivedPass = await deriveDemoSecret(salt, persona);
    const cred = await createUserWithEmailAndPassword(
      auth,
      ephemeralEmail,
      derivedPass
    );
    window.localStorage.setItem(
      seedKey,
      JSON.stringify({ uid: cred.user.uid, email: ephemeralEmail, salt })
    );
    await updateProfile(cred.user, {
      displayName: identity.displayName,
    }).catch(() => {});

    const session = createDemoSessionHandle(
      cred.user.uid,
      ephemeralEmail,
      identity.displayName,
      cred.user
    );
    upsertUserProfile(session, {
      uid: cred.user.uid,
      displayName: identity.displayName,
      email: ephemeralEmail,
      photoURL: null,
      isDemo: true,
      createdAt: new Date().toISOString(),
    }).catch(() => {});

    return {
      uid: cred.user.uid,
      email: ephemeralEmail,
      displayName: identity.displayName,
      isDemo: true,
      demoPersona: persona,
      firebaseUser: cred.user,
    };
  } catch (err) {
    throw formatAuthError(err);
  }
}

/**
 * Authenticates the requested Demo Owner ("seeker") or Demo Finder ("finder")
 * account in either Firebase or Local Sandbox mode after server capability verification.
 */
export async function authenticateDemoPersona(
  persona: DemoPersona,
  isFirebaseMode: boolean
): Promise<AuthenticatedPersonaResult> {
  const checkRes = await fetch(API_ENDPOINTS.demoAuth, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ persona }),
  });
  if (!checkRes.ok) {
    const err = await parseJsonSafe<{ error?: string }>(checkRes);
    throw new Error(err.error || "Demo Workspace is currently disabled.");
  }

  if (isFirebaseMode) {
    return provisionFirebaseDemoPersona(persona);
  }

  const identity = getDemoIdentity(persona);
  const result: AuthenticatedPersonaResult = {
    uid: identity.uid,
    email: identity.email,
    displayName: identity.displayName,
    isDemo: true,
    demoPersona: persona,
    firebaseUser: null,
  };

  window.localStorage.setItem(
    SANDBOX_STORAGE_KEY,
    JSON.stringify({
      uid: result.uid,
      email: result.email,
      displayName: result.displayName,
      isDemo: true,
      demoPersona: result.demoPersona,
    })
  );

  const session = createDemoSessionHandle(
    result.uid,
    result.email,
    result.displayName,
    null
  );
  await upsertUserProfile(session, {
    uid: result.uid,
    displayName: result.displayName,
    email: result.email,
    photoURL: null,
    isDemo: true,
    createdAt: new Date().toISOString(),
  });

  return result;
}

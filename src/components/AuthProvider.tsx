"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  getFirebaseAuth,
  getGoogleProvider,
  isFirebaseConfigured,
} from "@/config/firebase-client";
import {
  getUnreadNotificationCount,
  upsertUserProfile,
  type CallerSession,
} from "@/services/data-client";
import type { UserProfile } from "@/types";

export interface ActiveUser {
  uid: string;
  email: string;
  displayName: string;
  isDemo: boolean;
  demoPersona?: "seeker" | "finder";
}

interface AuthContextValue {
  user: ActiveUser | null;
  loading: boolean;
  isFirebaseMode: boolean;
  demoWorkspaceEnabled: boolean;
  unreadNotifications: number;
  refreshNotifications: () => Promise<void>;
  setUnreadNotificationsCount: (count: number) => void;
  getCallerSession: () => CallerSession | null;
  signInEmail: (email: string, password: string) => Promise<void>;
  registerEmail: (
    email: string,
    password: string,
    displayName: string
  ) => Promise<void>;
  signInGoogle: () => Promise<boolean>;
  enterDemoPersona: (persona: "seeker" | "finder") => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SANDBOX_STORAGE_KEY = "lfd_sandbox_user_v1";
const LEGACY_DEMO_CREDS_PREFIX = "lfd_demo_ephemeral_v1_";
const DEMO_SEED_PREFIX = "lfd_demo_seed_v2_";

async function parseJsonSafe<T>(res: Response): Promise<T> {
  const text = await res.text();
  try {
    return text ? (JSON.parse(text) as T) : ({} as T);
  } catch {
    return {} as T;
  }
}

function formatAuthError(err: unknown): Error {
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

async function deriveDemoSecret(
  saltHex: string,
  persona: "seeker" | "finder"
): Promise<string> {
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";

  if (typeof window !== "undefined" && window.crypto?.subtle) {
    const keyMaterial = await window.crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(`${saltHex}:${persona}:${origin}`),
      "PBKDF2",
      false,
      ["deriveBits"]
    );
    const bits = await window.crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: new TextEncoder().encode(`oops-found-it:${saltHex}`),
        iterations: 100_000,
        hash: "SHA-256",
      },
      keyMaterial,
      256
    );
    return Array.from(new Uint8Array(bits))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  // Deterministic fallback when WebCrypto subtle is unavailable (e.g., plain HTTP LAN host)
  const seed = `${saltHex}:${persona}:${origin}`;
  const out = new Uint8Array(32);
  for (let i = 0; i < seed.length; i++) {
    out[i % 32] = (out[i % 32] * 31 + seed.charCodeAt(i)) & 0xff;
  }
  return Array.from(out)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function getDemoIdentity(persona: "seeker" | "finder") {
  if (persona === "finder") {
    return {
      uid: "demo-finder-account",
      displayName: "Demo Finder (Maya)",
      email: "demo.finder@casefile.local",
    };
  }
  return {
    uid: "demo-seeker-account",
    displayName: "Demo Seeker (Alex)",
    email: "demo.seeker@casefile.local",
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ActiveUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const isFirebaseMode = isFirebaseConfigured();
  const demoWorkspaceEnabled =
    process.env.NEXT_PUBLIC_ENABLE_DEMO_WORKSPACE !== "false";

  const makeSessionFromUser = useCallback(
    (active: ActiveUser | null, fbUser: User | null): CallerSession | null => {
      if (!active) return null;
      return {
        uid: active.uid,
        email: active.email,
        displayName: active.displayName,
        getIdToken: async () => {
          if (fbUser) {
            return fbUser.getIdToken();
          }
          return null;
        },
      };
    },
    []
  );

  const refreshNotifications = useCallback(async () => {
    const session = makeSessionFromUser(user, firebaseUser);
    if (!session) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const count = await getUnreadNotificationCount(session);
      setUnreadNotifications(count);
    } catch {
      // Ignore silent polling errors
    }
  }, [firebaseUser, makeSessionFromUser, user]);

  useEffect(() => {
    if (isFirebaseMode) {
      const auth = getFirebaseAuth();
      if (!auth) {
        setLoading(false);
        return;
      }
      getRedirectResult(auth)
        .then(async (redirectCred) => {
          if (!redirectCred?.user) return;
          const fbUser = redirectCred.user;
          const active: ActiveUser = {
            uid: fbUser.uid,
            email: fbUser.email || "",
            displayName:
              fbUser.displayName || fbUser.email?.split("@")[0] || "Community Member",
            isDemo: false,
          };
          setFirebaseUser(fbUser);
          setUser(active);
          const session = makeSessionFromUser(active, fbUser);
          if (session) {
            try {
              await upsertUserProfile(session, {
                uid: fbUser.uid,
                displayName: active.displayName,
                email: active.email,
                photoURL: fbUser.photoURL,
                isDemo: false,
                createdAt: new Date().toISOString(),
              });
            } catch {
              // Non-blocking profile sync
            }
          }
        })
        .catch(() => {
          // Ignore silent redirect check failures
        });

      const unsub = onAuthStateChanged(auth, (fbUser) => {
        setFirebaseUser(fbUser);
        if (fbUser) {
          const persona = fbUser.email?.includes("demo.finder")
            ? "finder"
            : fbUser.email?.includes("demo.seeker")
              ? "seeker"
              : undefined;
          setUser({
            uid: fbUser.uid,
            email: fbUser.email || "",
            displayName: fbUser.displayName || fbUser.email?.split("@")[0] || "User",
            isDemo: Boolean(persona),
            demoPersona: persona,
          });
        } else {
          setUser(null);
        }
        setLoading(false);
      });
      return () => unsub();
    }

    // Local Sandbox Mode hydration
    try {
      const raw = window.localStorage.getItem(SANDBOX_STORAGE_KEY);
      if (raw) {
        setUser(JSON.parse(raw) as ActiveUser);
      }
    } catch {
      // ignore invalid storage
    }
    setLoading(false);
  }, [isFirebaseMode, makeSessionFromUser]);

  useEffect(() => {
    if (user) {
      void refreshNotifications();
    } else {
      setUnreadNotifications(0);
    }
  }, [user, refreshNotifications]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      const cleanEmail = email.trim();
      if (isFirebaseMode) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase Auth is not initialized.");
        try {
          const cred = await signInWithEmailAndPassword(
            auth,
            cleanEmail,
            password
          );
          setFirebaseUser(cred.user);
          setUser({
            uid: cred.user.uid,
            email: cred.user.email || cleanEmail,
            displayName:
              cred.user.displayName || cleanEmail.split("@")[0] || "User",
            isDemo: false,
          });
        } catch (err) {
          throw formatAuthError(err);
        }
        return;
      }

      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sandboxSignIn",
          email: cleanEmail,
          password,
        }),
      });
      const data = await parseJsonSafe<{
        user?: UserProfile;
        error?: string;
      }>(res);
      if (!res.ok || !data.user) {
        throw new Error(data.error || "Invalid email or password.");
      }
      const active: ActiveUser = {
        uid: data.user.uid,
        email: data.user.email,
        displayName: data.user.displayName,
        isDemo: false,
      };
      window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(active));
      setUser(active);
    },
    [isFirebaseMode]
  );

  const registerEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      const cleanEmail = email.trim();
      if (isFirebaseMode) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase Auth is not initialized.");
        let cred;
        try {
          cred = await createUserWithEmailAndPassword(
            auth,
            cleanEmail,
            password
          );
        } catch (err) {
          throw formatAuthError(err);
        }
        const finalName = displayName.trim() || cleanEmail.split("@")[0];
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: finalName }).catch(
            () => {}
          );
        }
        const active: ActiveUser = {
          uid: cred.user.uid,
          email: cred.user.email || cleanEmail,
          displayName: finalName,
          isDemo: false,
        };
        setFirebaseUser(cred.user);
        setUser(active);
        const session = makeSessionFromUser(active, cred.user);
        if (session) {
          try {
            await upsertUserProfile(session, {
              uid: cred.user.uid,
              displayName: finalName,
              email: cred.user.email || cleanEmail,
              photoURL: null,
              isDemo: false,
              createdAt: new Date().toISOString(),
            });
          } catch {
            // Non-blocking profile sync
          }
        }
        return;
      }

      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sandboxRegister",
          email: cleanEmail,
          password,
          displayName,
        }),
      });
      const data = await parseJsonSafe<{
        user?: UserProfile;
        error?: string;
      }>(res);
      if (!res.ok || !data.user) {
        throw new Error(data.error || "Registration failed.");
      }
      const active: ActiveUser = {
        uid: data.user.uid,
        email: data.user.email,
        displayName: data.user.displayName,
        isDemo: false,
      };
      window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(active));
      setUser(active);
    },
    [isFirebaseMode, makeSessionFromUser]
  );

  const signInGoogle = useCallback(async (): Promise<boolean> => {
    if (!isFirebaseMode) {
      throw new Error(
        "Google Sign-In requires Firebase credentials in .env.local. Use Email Sign-In or the Demo Workspace in Local Sandbox Mode."
      );
    }
    const auth = getFirebaseAuth();
    if (!auth) throw new Error("Firebase Auth is not initialized.");

    let cred;
    try {
      cred = await signInWithPopup(auth, getGoogleProvider());
    } catch (err) {
      const code =
        typeof err === "object" && err !== null && "code" in err
          ? String((err as { code?: unknown }).code || "")
          : "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/operation-not-supported-in-this-environment"
      ) {
        await signInWithRedirect(auth, getGoogleProvider());
        return false;
      }
      throw formatAuthError(err);
    }

    const active: ActiveUser = {
      uid: cred.user.uid,
      email: cred.user.email || "",
      displayName: cred.user.displayName || "Community Member",
      isDemo: false,
    };
    setFirebaseUser(cred.user);
    setUser(active);

    const session = makeSessionFromUser(active, cred.user);
    if (session) {
      try {
        await upsertUserProfile(session, {
          uid: cred.user.uid,
          displayName: active.displayName,
          email: active.email,
          photoURL: cred.user.photoURL,
          isDemo: false,
          createdAt: new Date().toISOString(),
        });
      } catch {
        // Non-blocking profile sync
      }
    }
    return true;
  }, [isFirebaseMode, makeSessionFromUser]);

  const enterDemoPersona = useCallback(
    async (persona: "seeker" | "finder") => {
      const checkRes = await fetch("/api/demo-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona }),
      });
      if (!checkRes.ok) {
        const err = await parseJsonSafe<{ error?: string }>(checkRes);
        throw new Error(err.error || "Demo Workspace is currently disabled.");
      }

      const identity = getDemoIdentity(persona);

      if (isFirebaseMode) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase Auth unavailable.");

        // Remove any legacy keys so zero plaintext demo passwords stay in browser storage
        window.localStorage.removeItem(`${LEGACY_DEMO_CREDS_PREFIX}${persona}`);

        const seedKey = `${DEMO_SEED_PREFIX}${persona}`;
        const seedRaw = window.localStorage.getItem(seedKey);

        if (seedRaw) {
          try {
            const parsed = JSON.parse(seedRaw) as { email?: string; salt?: string };
            if (parsed.email && parsed.salt) {
              const derivedPass = await deriveDemoSecret(parsed.salt, persona);
              const cred = await signInWithEmailAndPassword(
                auth,
                parsed.email,
                derivedPass
              );
              const active: ActiveUser = {
                uid: cred.user.uid,
                email: parsed.email,
                displayName: cred.user.displayName || identity.displayName,
                isDemo: true,
                demoPersona: persona,
              };
              setFirebaseUser(cred.user);
              setUser(active);
              return;
            }
          } catch {
            // Seed failed or was invalidated — rotate cleanly to a fresh demo identity below
            window.localStorage.removeItem(seedKey);
          }
        }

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
            JSON.stringify({ email: ephemeralEmail, salt })
          );
          await updateProfile(cred.user, {
            displayName: identity.displayName,
          }).catch(() => {});

          const active: ActiveUser = {
            uid: cred.user.uid,
            email: ephemeralEmail,
            displayName: identity.displayName,
            isDemo: true,
            demoPersona: persona,
          };
          setFirebaseUser(cred.user);
          setUser(active);

          const session = makeSessionFromUser(active, cred.user);
          if (session) {
            try {
              await upsertUserProfile(session, {
                uid: cred.user.uid,
                displayName: identity.displayName,
                email: ephemeralEmail,
                photoURL: null,
                isDemo: true,
                createdAt: new Date().toISOString(),
              });
            } catch {
              // Non-blocking profile sync
            }
          }
        } catch (err) {
          throw formatAuthError(err);
        }
        return;
      }

      const active: ActiveUser = {
        uid: identity.uid,
        email: identity.email,
        displayName: identity.displayName,
        isDemo: true,
        demoPersona: persona,
      };
      window.localStorage.setItem(SANDBOX_STORAGE_KEY, JSON.stringify(active));
      setUser(active);
      const session = makeSessionFromUser(active, null);
      if (session) {
        await upsertUserProfile(session, {
          uid: active.uid,
          displayName: active.displayName,
          email: active.email,
          photoURL: null,
          isDemo: true,
          createdAt: new Date().toISOString(),
        });
      }
    },
    [isFirebaseMode, makeSessionFromUser]
  );

  const signOut = useCallback(async () => {
    if (isFirebaseMode) {
      const auth = getFirebaseAuth();
      if (auth) await firebaseSignOut(auth);
      setUser(null);
      return;
    }
    window.localStorage.removeItem(SANDBOX_STORAGE_KEY);
    setUser(null);
  }, [isFirebaseMode]);

  const getCallerSession = useCallback(
    () => makeSessionFromUser(user, firebaseUser),
    [firebaseUser, makeSessionFromUser, user]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      loading,
      isFirebaseMode,
      demoWorkspaceEnabled,
      unreadNotifications,
      refreshNotifications,
      setUnreadNotificationsCount: setUnreadNotifications,
      getCallerSession,
      signInEmail,
      registerEmail,
      signInGoogle,
      enterDemoPersona,
      signOut,
    }),
    [
      user,
      loading,
      isFirebaseMode,
      demoWorkspaceEnabled,
      unreadNotifications,
      refreshNotifications,
      getCallerSession,
      signInEmail,
      registerEmail,
      signInGoogle,
      enterDemoPersona,
      signOut,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider.");
  }
  return ctx;
}

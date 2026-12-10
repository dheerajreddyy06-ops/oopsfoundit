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
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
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
  signInGoogle: () => Promise<void>;
  enterDemoPersona: (persona: "seeker" | "finder") => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const SANDBOX_STORAGE_KEY = "lfd_sandbox_user_v1";
const LEGACY_DEMO_CREDS_PREFIX = "lfd_demo_ephemeral_v1_";
const DEMO_SEED_PREFIX = "lfd_demo_seed_v2_";

async function deriveDemoSecret(
  saltHex: string,
  persona: "seeker" | "finder"
): Promise<string> {
  const origin =
    typeof window !== "undefined"
      ? window.location.origin
      : "http://localhost:3000";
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
  }, [isFirebaseMode]);

  useEffect(() => {
    if (user) {
      void refreshNotifications();
    } else {
      setUnreadNotifications(0);
    }
  }, [user, refreshNotifications]);

  const signInEmail = useCallback(
    async (email: string, password: string) => {
      if (isFirebaseMode) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase Auth is not initialized.");
        await signInWithEmailAndPassword(auth, email, password);
        return;
      }

      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sandboxSignIn", email, password }),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        error?: string;
      };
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
      if (isFirebaseMode) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase Auth is not initialized.");
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        const finalName = displayName.trim() || email.split("@")[0];
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: finalName });
        }
        const active: ActiveUser = {
          uid: cred.user.uid,
          email: cred.user.email || email,
          displayName: finalName,
          isDemo: false,
        };
        setUser(active);
        const session = makeSessionFromUser(active, cred.user);
        if (session) {
          await upsertUserProfile(session, {
            uid: cred.user.uid,
            displayName: finalName,
            email: cred.user.email || email,
            photoURL: null,
            isDemo: false,
            createdAt: new Date().toISOString(),
          });
        }
        return;
      }

      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sandboxRegister",
          email,
          password,
          displayName,
        }),
      });
      const data = (await res.json()) as {
        user?: UserProfile;
        error?: string;
      };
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

  const signInGoogle = useCallback(async () => {
    if (!isFirebaseMode) {
      throw new Error(
        "Google Sign-In requires Firebase credentials in .env.local. Use Email Sign-In or the Demo Workspace in Local Sandbox Mode."
      );
    }
    const auth = getFirebaseAuth();
    if (!auth) throw new Error("Firebase Auth is not initialized.");
    const cred = await signInWithPopup(auth, getGoogleProvider());
    const session = makeSessionFromUser(
      {
        uid: cred.user.uid,
        email: cred.user.email || "",
        displayName: cred.user.displayName || "Community Member",
        isDemo: false,
      },
      cred.user
    );
    if (session) {
      await upsertUserProfile(session, {
        uid: cred.user.uid,
        displayName: cred.user.displayName || "Community Member",
        email: cred.user.email || "",
        photoURL: cred.user.photoURL,
        isDemo: false,
        createdAt: new Date().toISOString(),
      });
    }
  }, [isFirebaseMode, makeSessionFromUser]);

  const enterDemoPersona = useCallback(
    async (persona: "seeker" | "finder") => {
      const checkRes = await fetch("/api/demo-auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ persona }),
      });
      if (!checkRes.ok) {
        const err = (await checkRes.json()) as { error?: string };
        throw new Error(err.error || "Demo Workspace is currently disabled.");
      }

      const identity = getDemoIdentity(persona);

      if (isFirebaseMode) {
        const auth = getFirebaseAuth();
        if (!auth) throw new Error("Firebase Auth unavailable.");

        // Remove any legacy keys so zero plaintext demo passwords stay in browser storage
        window.localStorage.removeItem(`${LEGACY_DEMO_CREDS_PREFIX}${persona}`);

        const seedKey = `${DEMO_SEED_PREFIX}${persona}`;
        let seedRaw = window.localStorage.getItem(seedKey);
        if (!seedRaw) {
          const randSuffix = crypto.randomUUID().slice(0, 8);
          const ephemeralEmail = `demo.${persona}.${randSuffix}@casefile-demo.local`;
          const saltBytes = crypto.getRandomValues(new Uint8Array(16));
          const salt = Array.from(saltBytes)
            .map((b) => b.toString(16).padStart(2, "0"))
            .join("");
          seedRaw = JSON.stringify({ email: ephemeralEmail, salt });
          window.localStorage.setItem(seedKey, seedRaw);

          const derivedPass = await deriveDemoSecret(salt, persona);
          const cred = await createUserWithEmailAndPassword(
            auth,
            ephemeralEmail,
            derivedPass
          );
          await updateProfile(cred.user, { displayName: identity.displayName });
          const active: ActiveUser = {
            uid: cred.user.uid,
            email: ephemeralEmail,
            displayName: identity.displayName,
            isDemo: true,
            demoPersona: persona,
          };
          setUser(active);
          const session = makeSessionFromUser(active, cred.user);
          if (session) {
            await upsertUserProfile(session, {
              uid: cred.user.uid,
              displayName: identity.displayName,
              email: ephemeralEmail,
              photoURL: null,
              isDemo: true,
              createdAt: new Date().toISOString(),
            });
          }
          return;
        }

        const parsed = JSON.parse(seedRaw) as { email: string; salt: string };
        const derivedPass = await deriveDemoSecret(parsed.salt, persona);
        try {
          const cred = await signInWithEmailAndPassword(
            auth,
            parsed.email,
            derivedPass
          );
          setUser({
            uid: cred.user.uid,
            email: parsed.email,
            displayName: cred.user.displayName || identity.displayName,
            isDemo: true,
            demoPersona: persona,
          });
        } catch {
          const cred = await createUserWithEmailAndPassword(
            auth,
            parsed.email,
            derivedPass
          );
          await updateProfile(cred.user, { displayName: identity.displayName });
          setUser({
            uid: cred.user.uid,
            email: parsed.email,
            displayName: identity.displayName,
            isDemo: true,
            demoPersona: persona,
          });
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

"use client";

/**
 * @module components/AuthProvider
 * Global client authentication context supporting Firebase Auth (Email/Google),
 * Local Sandbox sessions, and serialized one-click Owner/Finder demo switching.
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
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
import type { DemoPersona } from "@/config/demo";
import { getDemoIdentity } from "@/config/demo";
import {
  getFirebaseAuth,
  getGoogleProvider,
  isFirebaseConfigured,
} from "@/config/firebase-client";
import { API_ENDPOINTS } from "@/config/limits";
import {
  getUnreadNotificationCount,
  upsertUserProfile,
  type CallerSession,
} from "@/services/data-client";
import {
  SANDBOX_STORAGE_KEY,
  authenticateDemoPersona,
} from "@/services/demo-session";
import type { UserProfile } from "@/types";
import { formatAuthError, parseJsonSafe } from "@/utils/auth-helpers";

export interface ActiveUser {
  uid: string;
  email: string;
  displayName: string;
  isDemo: boolean;
  demoPersona?: DemoPersona;
}

interface AuthContextValue {
  user: ActiveUser | null;
  loading: boolean;
  isFirebaseMode: boolean;
  demoWorkspaceEnabled: boolean;
  switchingPersona: DemoPersona | null;
  switchError: string | null;
  clearSwitchError: () => void;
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
  enterDemoPersona: (persona: DemoPersona) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function detectFirebaseDemoPersona(email: string | null): DemoPersona | undefined {
  if (!email) return undefined;
  if (email.includes("demo.finder")) return "finder";
  if (email.includes("demo.seeker")) return "seeker";
  return undefined;
}

function buildActiveUserFromFirebase(fbUser: User): ActiveUser {
  const persona = detectFirebaseDemoPersona(fbUser.email);
  const demoFallbackName = persona ? getDemoIdentity(persona).displayName : null;
  return {
    uid: fbUser.uid,
    email: fbUser.email || "",
    displayName:
      fbUser.displayName ||
      demoFallbackName ||
      fbUser.email?.split("@")[0] ||
      "Community Member",
    isDemo: Boolean(persona),
    demoPersona: persona,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<ActiveUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingPersona, setSwitchingPersona] = useState<DemoPersona | null>(null);
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const switchQueueRef = useRef<Promise<void>>(Promise.resolve());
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
        getIdToken: async () => (fbUser ? fbUser.getIdToken() : null),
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
      // Non-blocking polling tolerance
    }
  }, [firebaseUser, makeSessionFromUser, user]);

  useEffect(() => {
    if (!isFirebaseMode) {
      try {
        const raw = window.localStorage.getItem(SANDBOX_STORAGE_KEY);
        if (raw) setUser(JSON.parse(raw) as ActiveUser);
      } catch {
        // Ignore corrupted sandbox cache
      }
      setLoading(false);
      return;
    }

    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }

    getRedirectResult(auth)
      .then(async (redirectCred) => {
        if (!redirectCred?.user) return;
        const active = buildActiveUserFromFirebase(redirectCred.user);
        setFirebaseUser(redirectCred.user);
        setUser(active);
        const session = makeSessionFromUser(active, redirectCred.user);
        if (session) {
          upsertUserProfile(session, {
            uid: active.uid,
            displayName: active.displayName,
            email: active.email,
            photoURL: redirectCred.user.photoURL,
            isDemo: active.isDemo,
            createdAt: new Date().toISOString(),
          }).catch(() => {});
        }
      })
      .catch(() => {});

    const unsub = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setUser(fbUser ? buildActiveUserFromFirebase(fbUser) : null);
      setLoading(false);
    });
    return () => unsub();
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
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
          setFirebaseUser(cred.user);
          setUser(buildActiveUserFromFirebase(cred.user));
        } catch (err) {
          throw formatAuthError(err);
        }
        return;
      }

      const res = await fetch(API_ENDPOINTS.sandbox, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sandboxSignIn",
          email: cleanEmail,
          password,
        }),
      });
      const data = await parseJsonSafe<{ user?: UserProfile; error?: string }>(res);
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
          cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        } catch (err) {
          throw formatAuthError(err);
        }
        const finalName = displayName.trim() || cleanEmail.split("@")[0];
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: finalName }).catch(() => {});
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
          upsertUserProfile(session, {
            uid: cred.user.uid,
            displayName: finalName,
            email: active.email,
            photoURL: null,
            isDemo: false,
            createdAt: new Date().toISOString(),
          }).catch(() => {});
        }
        return;
      }

      const res = await fetch(API_ENDPOINTS.sandbox, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sandboxRegister",
          email: cleanEmail,
          password,
          displayName,
        }),
      });
      const data = await parseJsonSafe<{ user?: UserProfile; error?: string }>(res);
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
        "Google Sign-In requires Firebase credentials in .env.local. Use Email Sign-In or the Demo Workspace."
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

    const active = buildActiveUserFromFirebase(cred.user);
    setFirebaseUser(cred.user);
    setUser(active);
    const session = makeSessionFromUser(active, cred.user);
    if (session) {
      upsertUserProfile(session, {
        uid: cred.user.uid,
        displayName: active.displayName,
        email: active.email,
        photoURL: cred.user.photoURL,
        isDemo: false,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
    }
    return true;
  }, [isFirebaseMode, makeSessionFromUser]);

  const enterDemoPersona = useCallback(
    async (persona: DemoPersona) => {
      if (user?.isDemo && user.demoPersona === persona) {
        setSwitchError(null);
        return;
      }

      const task = switchQueueRef.current.then(async () => {
        setSwitchError(null);
        setSwitchingPersona(persona);
        try {
          const result = await authenticateDemoPersona(persona, isFirebaseMode);
          setFirebaseUser(result.firebaseUser);
          setUser({
            uid: result.uid,
            email: result.email,
            displayName: result.displayName,
            isDemo: true,
            demoPersona: result.demoPersona,
          });
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Could not switch between Owner and Finder mode.";
          setSwitchError(msg);
          throw err;
        } finally {
          setSwitchingPersona(null);
        }
      });

      switchQueueRef.current = task.catch(() => {});
      return task;
    },
    [isFirebaseMode, user?.demoPersona, user?.isDemo]
  );

  const signOut = useCallback(async () => {
    setSwitchError(null);
    if (isFirebaseMode) {
      const auth = getFirebaseAuth();
      if (auth) await firebaseSignOut(auth);
      setFirebaseUser(null);
      setUser(null);
      return;
    }
    window.localStorage.removeItem(SANDBOX_STORAGE_KEY);
    setUser(null);
  }, [isFirebaseMode]);

  const clearSwitchError = useCallback(() => setSwitchError(null), []);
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
      switchingPersona,
      switchError,
      clearSwitchError,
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
      clearSwitchError,
      demoWorkspaceEnabled,
      enterDemoPersona,
      getCallerSession,
      isFirebaseMode,
      loading,
      refreshNotifications,
      registerEmail,
      signInEmail,
      signInGoogle,
      signOut,
      switchError,
      switchingPersona,
      unreadNotifications,
      user,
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

"use client";

/**
 * @module app/auth/page
 * Authentication & Judge Demo Workspace sign-in page supporting Firebase Email/Google
 * authentication, Local Sandbox registration/sign-in, and Owner/Finder persona entry.
 */
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Sparkles, UserCheck } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { FIELD_LIMITS } from "@/config/limits";

export default function AuthPage() {
  const router = useRouter();
  const {
    user,
    isFirebaseMode,
    demoWorkspaceEnabled,
    switchingPersona,
    signInEmail,
    registerEmail,
    signInGoogle,
    enterDemoPersona,
  } = useAuth();

  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isActionBusy = busy || switchingPersona !== null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const cleanEmail = email.trim();
    try {
      if (mode === "signin") {
        await signInEmail(cleanEmail, password);
      } else {
        await registerEmail(cleanEmail, password, displayName);
      }
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogle() {
    setError(null);
    setBusy(true);
    try {
      const completed = await signInGoogle();
      if (completed) {
        router.push("/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDemo(persona: "seeker" | "finder") {
    setError(null);
    setBusy(true);
    try {
      await enterDemoPersona(persona);
      router.push("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Demo entry failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-6">
      <header className="space-y-1.5">
        <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
          Account &amp; demo access
        </span>
        <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[var(--ofi-ink)]">
          Sign in to manage reports &amp; verifications
        </h1>
        <p className="text-sm text-[var(--ofi-stone)]">
          {isFirebaseMode
            ? "Connected to Firebase Authentication (Email/Password & Google Sign-In)."
            : "Running in Local Sandbox mode with full matching, encryption, and verification rules active."}
        </p>
      </header>

      {user && (
        <div className="ofi-alert-success flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            <UserCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Currently signed in as <strong>{user.displayName}</strong> (
              {user.email})
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="ofi-btn-primary min-h-[40px] px-4 text-xs"
          >
            Go to dashboard
          </button>
        </div>
      )}

      {error && (
        <div role="alert" className="ofi-alert-error">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section
          aria-label="Account sign in and registration"
          className="ofi-card p-6 space-y-5"
        >
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="flex rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-1"
          >
            <button
              id="auth-tab-signin"
              type="button"
              role="tab"
              tabIndex={mode === "signin" ? 0 : -1}
              aria-selected={mode === "signin"}
              aria-controls="auth-form-panel"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  setMode("register");
                  setError(null);
                  document.getElementById("auth-tab-register")?.focus();
                }
              }}
              className={`flex-1 min-h-[38px] rounded-[4px] text-sm font-medium transition-colors cursor-pointer ${
                mode === "signin"
                  ? "bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)]"
                  : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
              }`}
            >
              Sign in
            </button>
            <button
              id="auth-tab-register"
              type="button"
              role="tab"
              tabIndex={mode === "register" ? 0 : -1}
              aria-selected={mode === "register"}
              aria-controls="auth-form-panel"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  setMode("signin");
                  setError(null);
                  document.getElementById("auth-tab-signin")?.focus();
                }
              }}
              className={`flex-1 min-h-[38px] rounded-[4px] text-sm font-medium transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)]"
                  : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
              }`}
            >
              Create account
            </button>
          </div>

          <div
            id="auth-form-panel"
            role="tabpanel"
            aria-labelledby={mode === "signin" ? "auth-tab-signin" : "auth-tab-register"}
          >
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {mode === "register" && (
                <div>
                  <label
                    htmlFor="auth-display-name"
                    className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
                  >
                    Display name
                  </label>
                  <input
                    id="auth-display-name"
                    name="auth-display-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g., Jordan Taylor"
                    className="ofi-input"
                  />
                </div>
              )}

              <div>
                <label
                  htmlFor="auth-email"
                  className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
                >
                  Email address
                </label>
                <input
                  id="auth-email"
                  name="auth-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="ofi-input"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-password"
                  className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
                >
                  Password
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      mode === "signin" ? "current-password" : "new-password"
                    }
                    required
                    minLength={FIELD_LIMITS.minPasswordLength}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={`Minimum ${FIELD_LIMITS.minPasswordLength} characters`}
                    className="ofi-input pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-[4px] text-[var(--ofi-stone)] hover:bg-[var(--ofi-oat-low)] hover:text-[var(--ofi-ink)] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--ofi-stone)] inline-flex items-center gap-1">
                  <Lock className="h-3 w-3 text-[var(--ofi-success)] shrink-0" aria-hidden="true" />
                  <span>
                    Passwords are masked and cryptographically hashed (never
                    stored in plaintext).
                  </span>
                </p>
              </div>

              <button
                type="submit"
                disabled={isActionBusy}
                aria-busy={isActionBusy}
                className="w-full ofi-btn-primary"
              >
                {isActionBusy && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {mode === "signin" ? "Sign in with email" : "Create account"}
                </span>
              </button>
            </form>
          </div>

          {isFirebaseMode && (
            <div className="pt-4 border-t border-[var(--ofi-border)]">
              <button
                type="button"
                disabled={isActionBusy}
                onClick={() => void handleGoogle()}
                className="w-full ofi-btn-secondary bg-[var(--ofi-bg)]"
              >
                Continue with Google
              </button>
            </div>
          )}
        </section>

        {demoWorkspaceEnabled && (
          <section
            aria-labelledby="demo-workspace-heading"
            className="ofi-card-muted p-6 space-y-5 flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Instant demo workspace</span>
              </div>
              <h2
                id="demo-workspace-heading"
                className="font-serif text-2xl font-medium text-[var(--ofi-ink)]"
              >
                Test with Demo User 1 &amp; Demo User 2
              </h2>
              <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
                No passwords and no rigid roles—both Demo User 1 and Demo User 2
                can report lost or found items, click <strong>I found this</strong>{" "}
                directly on any lost post, answer 2+ security questions, and verify
                alerts cleanly. Switch between <strong>Demo 1</strong> and{" "}
                <strong>Demo 2</strong> anytime in the top bar.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={isActionBusy}
                onClick={() => void handleDemo("finder")}
                className="w-full rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-4 text-left hover:bg-[var(--ofi-bg)] transition-colors cursor-pointer disabled:cursor-wait space-y-1"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-serif text-lg font-medium text-[var(--ofi-ink)]">
                    Enter as Demo User 1
                  </span>
                  <span className="rounded-full bg-[var(--ofi-primary-container)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-primary-ink)]">
                    Primary tester
                  </span>
                </div>
                <p className="text-xs text-[var(--ofi-stone)]">
                  Report a lost or found item, receive alerts when someone replies{" "}
                  <strong>I found this</strong>, and review verification matches.
                </p>
              </button>

              <button
                type="button"
                disabled={isActionBusy}
                onClick={() => void handleDemo("seeker")}
                className="w-full rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-4 text-left hover:bg-[var(--ofi-primary-container)]/40 transition-colors cursor-pointer disabled:cursor-wait space-y-1"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-serif text-lg font-medium text-[var(--ofi-ink)]">
                    Enter as Demo User 2
                  </span>
                  <span className="rounded-full bg-[var(--ofi-secondary-container)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-secondary-ink)]">
                    Second tester
                  </span>
                </div>
                <p className="text-xs text-[var(--ofi-stone)]">
                  Reply <strong>I found this</strong> on User 1&apos;s lost post
                  with 2+ questions (without duplicating the listing), or test
                  claiming any found post.
                </p>
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

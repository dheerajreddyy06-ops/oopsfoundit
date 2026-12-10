"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, Loader2, Lock, Sparkles, UserCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export default function AuthPage() {
  const router = useRouter();
  const {
    user,
    isFirebaseMode,
    demoWorkspaceEnabled,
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <div className="space-y-1.5">
        <span className="text-xs font-mono font-medium uppercase tracking-wider text-[#C9BEFF]">
          Account &amp; demo access
        </span>
        <h1 className="text-[30px] lg:text-[38px] font-semibold tracking-tight text-[#F2F2F5]">
          Sign in to manage reports &amp; verifications
        </h1>
        <p className="text-sm text-[#B8B8BE]">
          {isFirebaseMode
            ? "Connected to Firebase Authentication (Email/Password & Google Sign-In)."
            : "Running in Local Sandbox mode with full matching, encryption, and verification rules active."}
        </p>
      </div>

      {user && (
        <div className="rounded-[10px] border border-emerald-400/35 bg-emerald-950/60 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-emerald-200">
            <UserCheck className="h-4 w-4 shrink-0 text-[#36D67E]" />
            <span>
              Currently signed in as <strong>{user.displayName}</strong> (
              {user.email})
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="min-h-[40px] rounded-[6px] bg-[#F4F4F6] px-4 text-xs font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer"
          >
            Go to dashboard
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-rose-400/35 bg-rose-950/60 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Standard Auth Card */}
        <section className="glass-panel rounded-[14px] p-6 space-y-5">
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="flex rounded-[8px] border border-white/15 bg-[#0D0D11]/90 p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`flex-1 min-h-[38px] rounded-[6px] text-sm font-medium transition-colors cursor-pointer ${
                mode === "signin"
                  ? "bg-white/15 text-[#F2F2F5] border border-white/20"
                  : "text-[#B8B8BE] hover:text-white"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={`flex-1 min-h-[38px] rounded-[6px] text-sm font-medium transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-white/15 text-[#F2F2F5] border border-white/20"
                  : "text-[#B8B8BE] hover:text-white"
              }`}
            >
              Create account
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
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
                  className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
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
                className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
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
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="glass-input min-h-[44px] w-full rounded-[8px] pl-3.5 pr-11 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-[4px] text-[#B8B8BE] hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[#B8B8BE] inline-flex items-center gap-1">
                <Lock className="h-3 w-3 text-[#36D67E] shrink-0" />
                <span>
                  Passwords are masked and cryptographically hashed (never
                  stored in plaintext).
                </span>
              </p>
            </div>

            <button
              type="submit"
              disabled={busy}
              aria-busy={busy}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#F4F4F6] text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {mode === "signin" ? "Sign in with email" : "Create account"}
              </span>
            </button>
          </form>

          {isFirebaseMode && (
            <div className="pt-4 border-t border-white/10">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[8px] border border-white/20 bg-white/5 text-sm font-medium text-[#ECECF0] hover:bg-white/10 hover:border-white/35 transition-colors cursor-pointer disabled:opacity-60"
              >
                Continue with Google
              </button>
            </div>
          )}
        </section>

        {/* Demo Workspace Card */}
        {demoWorkspaceEnabled && (
          <section className="glass-panel rounded-[14px] p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-medium uppercase tracking-wider text-[#C9BEFF]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Judge demo workspace</span>
              </div>
              <h2 className="text-2xl font-semibold tracking-tight text-[#F2F2F5]">
                Test the full two-party recovery loop instantly
              </h2>
              <p className="text-sm text-[#B8B8BE] leading-relaxed">
                Switch cleanly between <strong className="text-[#F2F2F5]">Demo Finder</strong> and{" "}
                <strong className="text-[#F2F2F5]">Demo Seeker</strong> without hardcoded passwords. Each
                persona enforces real ownership isolation for reporting, AI
                matching, private clues, and handover approval.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDemo("finder")}
                className="w-full rounded-[10px] border border-white/15 bg-[#0D0D11]/90 p-4 text-left hover:bg-white/5 hover:border-[#36D67E]/50 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold text-[#F2F2F5]">
                    Enter as Demo Finder (Maya)
                  </span>
                  <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                    Finder
                  </span>
                </div>
                <p className="text-xs text-[#B8B8BE] mt-1">
                  Report a found item with private clues, review claims, and
                  approve handover.
                </p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDemo("seeker")}
                className="w-full rounded-[10px] border border-white/15 bg-[#0D0D11]/90 p-4 text-left hover:bg-white/5 hover:border-[#C9BEFF]/50 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-semibold text-[#F2F2F5]">
                    Enter as Demo Seeker (Alex)
                  </span>
                  <span className="rounded-full border border-[#C9BEFF]/35 bg-[#C9BEFF]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#E0D9FF]">
                    Owner
                  </span>
                </div>
                <p className="text-xs text-[#B8B8BE] mt-1">
                  Report a lost item, inspect AI matches, and answer private
                  verification prompts.
                </p>
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

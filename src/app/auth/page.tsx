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
        <span className="text-xs font-medium uppercase tracking-wider text-[#7D3926]">
          Account &amp; demo access
        </span>
        <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[#1F1E1B]">
          Sign in to manage reports &amp; verifications
        </h1>
        <p className="text-sm text-[#5C5850]">
          {isFirebaseMode
            ? "Connected to Firebase Authentication (Email/Password & Google Sign-In)."
            : "Running in Local Sandbox mode with full matching, encryption, and verification rules active."}
        </p>
      </div>

      {user && (
        <div className="rounded-[8px] border border-[#2D6A4F]/30 bg-[#E6F0EA] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-[#1B4332]">
            <UserCheck className="h-4 w-4 shrink-0" />
            <span>
              Currently signed in as <strong>{user.displayName}</strong> (
              {user.email})
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="min-h-[40px] rounded-[6px] bg-[#2D4A3E] px-4 text-xs font-medium text-white hover:bg-[#1E332A] cursor-pointer"
          >
            Go to dashboard
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[6px] border border-[#A63D2D]/30 bg-[#FAE8E4] p-4 text-sm text-[#7A281C]"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Standard Auth Card */}
        <section className="rounded-[10px] border border-[#E4DFD3] bg-white p-6 space-y-5">
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="flex rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={`flex-1 min-h-[38px] rounded-[4px] text-sm font-medium transition-colors cursor-pointer ${
                mode === "signin"
                  ? "bg-white text-[#1F1E1B] border border-[#E4DFD3]"
                  : "text-[#5C5850] hover:text-[#1F1E1B]"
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
              className={`flex-1 min-h-[38px] rounded-[4px] text-sm font-medium transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-white text-[#1F1E1B] border border-[#E4DFD3]"
                  : "text-[#5C5850] hover:text-[#1F1E1B]"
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
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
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
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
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
                className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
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
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white pl-3.5 pr-11 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center w-9 h-9 rounded-[4px] text-[#5C5850] hover:bg-[#F5F1E8] hover:text-[#1F1E1B] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[#5C5850] inline-flex items-center gap-1">
                <Lock className="h-3 w-3 text-[#2D6A4F] shrink-0" />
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
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[6px] bg-[#2D4A3E] text-sm font-medium text-white hover:bg-[#1E332A] transition-colors cursor-pointer disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>
                {mode === "signin" ? "Sign in with email" : "Create account"}
              </span>
            </button>
          </form>

          {isFirebaseMode && (
            <div className="pt-4 border-t border-[#E4DFD3]">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[6px] border border-[#E4DFD3] bg-[#FAF8F4] text-sm font-medium text-[#1F1E1B] hover:bg-[#F5F1E8] transition-colors cursor-pointer disabled:opacity-60"
              >
                Continue with Google
              </button>
            </div>
          )}
        </section>

        {/* Demo Workspace Card */}
        {demoWorkspaceEnabled && (
          <section className="rounded-[10px] border border-[#E4DFD3] bg-[#F5F1E8] p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[#7D3926]">
                <Sparkles className="h-3.5 w-3.5" />
                <span>Judge demo workspace</span>
              </div>
              <h2 className="font-serif text-2xl font-medium text-[#1F1E1B]">
                Test the full two-party recovery loop instantly
              </h2>
              <p className="text-sm text-[#5C5850] leading-relaxed">
                Switch cleanly between <strong>Demo Finder</strong> and{" "}
                <strong>Demo Seeker</strong> without hardcoded passwords. Each
                persona enforces real ownership isolation for reporting, AI
                matching, private clues, and handover approval.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDemo("finder")}
                className="w-full rounded-[8px] border border-[#E4DFD3] bg-white p-4 text-left hover:bg-[#FAF8F4] transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif text-lg font-medium text-[#1F1E1B]">
                    Enter as Demo Finder (Maya)
                  </span>
                  <span className="rounded-full bg-[#E6EFEA] px-2.5 py-0.5 text-[11px] font-medium text-[#1E332A]">
                    Finder
                  </span>
                </div>
                <p className="text-xs text-[#5C5850] mt-1">
                  Report a found item with private clues, review claims, and
                  approve handover.
                </p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDemo("seeker")}
                className="w-full rounded-[8px] border border-[#2D4A3E]/30 bg-white p-4 text-left hover:bg-[#E6EFEA]/30 transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="font-serif text-lg font-medium text-[#1F1E1B]">
                    Enter as Demo Seeker (Alex)
                  </span>
                  <span className="rounded-full bg-[#F7EAE6] px-2.5 py-0.5 text-[11px] font-medium text-[#7D3926]">
                    Owner
                  </span>
                </div>
                <p className="text-xs text-[#5C5850] mt-1">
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

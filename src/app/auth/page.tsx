"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck, Sparkles, UserCheck } from "lucide-react";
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
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      if (mode === "signin") {
        await signInEmail(email, password);
      } else {
        await registerEmail(email, password, displayName);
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
      await signInGoogle();
      router.push("/dashboard");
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
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="mb-8 space-y-2">
        <span className="text-xs font-mono uppercase tracking-wider text-[#B45309]">
          Account &amp; Demo Access
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A]">
          Sign in to manage casefiles &amp; verifications
        </h1>
        <p className="text-sm text-[#475569]">
          {isFirebaseMode
            ? "Connected to Firebase Authentication (Email/Password & Google Sign-In)."
            : "Running in Local Sandbox Mode (Firebase web config not set yet). All matching, sealing, and verification gates operate identically."}
        </p>
      </div>

      {user && (
        <div className="mb-6 rounded-xl border border-[#059669]/30 bg-[#ECFDF5] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-[#0F172A]">
            <UserCheck className="h-4 w-4 text-[#059669]" />
            <span>
              Currently signed in as <strong>{user.displayName}</strong> ({user.email})
            </span>
          </div>
          <button
            type="button"
            onClick={() => router.push("/dashboard")}
            className="rounded-lg bg-[#059669] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#047857] cursor-pointer"
          >
            Go to Dashboard
          </button>
        </div>
      )}

      {error && (
        <div className="mb-6 rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Standard Auth Card */}
        <section className="rounded-xl border border-[#E7E2D8] bg-white p-6 shadow-xs space-y-5">
          <div className="flex rounded-lg bg-[#F3EFE6] p-1">
            <button
              type="button"
              onClick={() => setMode("signin")}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                mode === "signin"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                mode === "register"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569]"
              }`}
            >
              Create Account
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === "register" && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="block text-xs font-medium text-[#475569] mb-1"
                >
                  Display Name
                </label>
                <input
                  id="auth-display-name"
                  name="auth-display-name"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Jordan Taylor"
                  className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Email Address
              </label>
              <input
                id="auth-email"
                name="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Password
              </label>
              <input
                id="auth-password"
                name="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F172A] py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] transition-colors cursor-pointer disabled:opacity-60"
            >
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>
                {mode === "signin" ? "Sign In with Email" : "Create Account"}
              </span>
            </button>
          </form>

          {isFirebaseMode && (
            <div className="pt-3 border-t border-[#E7E2D8]">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="w-full rounded-lg border border-[#E7E2D8] bg-white py-2.5 text-sm font-semibold text-[#0F172A] hover:bg-[#F3EFE6] transition-colors cursor-pointer"
              >
                Continue with Google
              </button>
            </div>
          )}
        </section>

        {/* Hackathon Judge Demo Workspace */}
        {demoWorkspaceEnabled && (
          <section className="rounded-xl border border-[#D97706]/35 bg-[#F3EFE6]/70 p-6 space-y-5 flex flex-col justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-md bg-white border border-[#E7E2D8] px-2.5 py-1 text-xs font-mono text-[#B45309]">
                <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                <span>HACKATHON JUDGE DEMO WORKSPACE</span>
              </div>

              <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">
                Test the full two-party recovery loop instantly
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                Switch cleanly between <strong>Demo Finder</strong> and{" "}
                <strong>Demo Seeker</strong> without hardcoded passwords. Each
                persona runs with real ownership isolation so you can test reporting,
                AI matching, private clue verification, and manual hand-off approval.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDemo("finder")}
                className="w-full rounded-xl border border-[#0F172A] bg-[#0F172A] p-4 text-left text-white hover:bg-[#1E293B] transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">
                    Enter as Demo Finder (Maya)
                  </span>
                  <ShieldCheck className="h-4 w-4 text-[#D97706]" />
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Report a found item with private hidden clues, review claims, and approve handoff.
                </p>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleDemo("seeker")}
                className="w-full rounded-xl border border-[#D97706] bg-[#D97706] p-4 text-left text-white hover:bg-[#B45309] transition-colors cursor-pointer disabled:opacity-60"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">
                    Enter as Demo Seeker (Alex)
                  </span>
                  <Sparkles className="h-4 w-4 text-white" />
                </div>
                <p className="text-xs text-amber-50 mt-1">
                  Report a lost item, inspect AI match explanations, and answer ownership verification questions.
                </p>
              </button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

"use client";

/**
 * @module components/matches/ClaimantVerificationCard
 * Claimant-facing interactive verification form enforcing remaining attempts UI
 * and handling verification-submitted waiting state cleanly.
 */
import React from "react";
import Link from "next/link";
import { Loader2, Lock, ShieldCheck } from "lucide-react";
import { SECURITY_LIMITS } from "@/config/limits";
import type { DemoPersona } from "@/config/demo";

interface ClaimantVerificationCardProps {
  status: string;
  activeQuestions: string[];
  answers: string[];
  attemptsUsed: number;
  attemptsRemaining: number;
  busyAction: string | null;
  isDemoUser: boolean;
  canSwitchToFinder: boolean;
  finderAccountLabel?: string;
  finderOwnerName?: string;
  switchingPersona: DemoPersona | null;
  onAnswerChange: (index: number, value: string) => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
  onSwitchToFinder: () => Promise<void>;
}

export function ClaimantVerificationCard({
  status,
  activeQuestions,
  answers,
  attemptsUsed,
  attemptsRemaining,
  busyAction,
  isDemoUser,
  canSwitchToFinder,
  finderAccountLabel,
  finderOwnerName,
  switchingPersona,
  onAnswerChange,
  onSubmit,
  onSwitchToFinder,
}: ClaimantVerificationCardProps) {
  if (status === "verification_submitted") {
    return (
      <div className="space-y-4">
        <h2 className="font-serif text-2xl font-medium text-[var(--ofi-ink)]">
          Waiting for the finder to confirm
        </h2>
        <p className="text-sm text-[var(--ofi-stone)]">
          Your approximate answers have been sent safely. Automatic approval is
          turned off for safety—pickup details only unlock after the finder
          reviews your response and clicks Confirm.
        </p>
        {isDemoUser && canSwitchToFinder ? (
          <button
            type="button"
            disabled={switchingPersona !== null}
            onClick={() => void onSwitchToFinder()}
            className="ofi-btn-primary text-xs px-4"
          >
            {switchingPersona === "finder" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>
              Switch to {finderAccountLabel || "Demo Finder"} to review →
            </span>
          </button>
        ) : (
          <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--ofi-stone)]">
              Finder account on record:{" "}
              <strong className="text-[var(--ofi-ink)]">
                {finderOwnerName || "Original Finder"}
              </strong>
              . Sign in with that account to review and unlock pickup details.
            </p>
            <Link href="/auth" className="ofi-btn-secondary text-xs px-3.5">
              Sign in as finder account
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={(e) => void onSubmit(e)} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ofi-primary-ink)]">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Security questions from finder</span>
        </span>
        <div className="flex items-center gap-2">
          {attemptsUsed > 0 && (
            <span className="rounded-full bg-[var(--ofi-warning-container)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-warning-ink)] tabular-nums">
              {attemptsRemaining} attempt{attemptsRemaining === 1 ? "" : "s"} left
            </span>
          )}
          <span className="rounded-full bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-stone)]">
            Exact wording not required
          </span>
        </div>
      </div>

      <p className="text-xs text-[var(--ofi-stone)] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] rounded-[6px] px-3 py-2">
          Give your best approximate answer—exact wording or spelling is not
          required. For security, the finder manually reviews answers before
          sharing pickup instructions (no automatic approval).
        </p>

      {activeQuestions.map((question, idx) => (
        <div key={idx} className="space-y-1.5">
          <label
            htmlFor={`verification-answer-${idx}`}
            className="block text-[13px] font-medium text-[var(--ofi-ink)]"
          >
            {idx + 1}. {question}
          </label>
          <input
            id={`verification-answer-${idx}`}
            name={`verification-answer-${idx}`}
            type="text"
            value={answers[idx] || ""}
            onChange={(e) => onAnswerChange(idx, e.target.value)}
            placeholder="Share what you remember (leave blank if unsure)..."
            className="ofi-input"
          />
        </div>
      ))}

      {attemptsUsed >= SECURITY_LIMITS.maxVerificationAttempts ? (
        <div role="alert" className="ofi-alert-error text-xs">
          Maximum {SECURITY_LIMITS.maxVerificationAttempts} verification attempts reached for this match.
        </div>
      ) : (
        <div className="pt-4 border-t border-[var(--ofi-border)] flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center min-h-[44px] text-sm font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
          >
            Not my item
          </Link>
          <button
            type="submit"
            disabled={busyAction !== null || switchingPersona !== null}
            className="ofi-btn-primary px-6"
          >
            {busyAction === "submit" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {busyAction === "submit" ? "Submitting..." : "Submit verification"}
            </span>
          </button>
        </div>
      )}
    </form>
  );
}

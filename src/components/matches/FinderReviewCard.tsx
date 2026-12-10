"use client";

/**
 * @module components/matches/FinderReviewCard
 * Finder-facing panel showing pending claimant response status, submitted answers,
 * AI advisory verdict (human approval gate), and Approve/Reject actions.
 */
import React from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Sparkles, XCircle } from "lucide-react";
import type { DemoPersona } from "@/config/demo";
import type { MatchRecord } from "@/types";

interface FinderReviewCardProps {
  match: MatchRecord;
  decisionNote: string;
  busyAction: string | null;
  isDemoUser: boolean;
  canSwitchToOwner: boolean;
  ownerAccountLabel?: string;
  ownerDisplayName?: string;
  switchingPersona: DemoPersona | null;
  onDecisionNoteChange: (val: string) => void;
  onDecision: (decision: "approve" | "reject") => Promise<void>;
  onSwitchToOwner: () => Promise<void>;
}

export function FinderReviewCard({
  match,
  decisionNote,
  busyAction,
  isDemoUser,
  canSwitchToOwner,
  ownerAccountLabel,
  ownerDisplayName,
  switchingPersona,
  onDecisionNoteChange,
  onDecision,
  onSwitchToOwner,
}: FinderReviewCardProps) {
  if (match.status === "candidate" || match.status === "verification_requested") {
    return (
      <div className="space-y-4">
        <h2 className="font-serif text-2xl font-medium text-[var(--ofi-ink)]">
          Waiting for the owner to answer
        </h2>
        <p className="text-sm text-[var(--ofi-stone)]">
          You&apos;ll receive an alert as soon as the claimant submits their
          verification response.
        </p>
        {isDemoUser && canSwitchToOwner ? (
          <button
            type="button"
            disabled={switchingPersona !== null}
            onClick={() => void onSwitchToOwner()}
            className="ofi-btn-primary text-xs px-4"
          >
            {switchingPersona === "seeker" && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>
              Switch to {ownerAccountLabel || "Demo Owner (Alex)"} to answer →
            </span>
          </button>
        ) : (
          <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-3.5 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-[var(--ofi-stone)]">
              Lost report owner:{" "}
              <strong className="text-[var(--ofi-ink)]">
                {ownerDisplayName || "Claimant account"}
              </strong>
              . They can answer verification questions from their dashboard.
            </p>
            <Link href="/auth" className="ofi-btn-secondary text-xs px-3.5">
              Sign in as owner account
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-4 space-y-3">
        {match.verificationQuestions.map((q, idx) => (
          <div key={idx} className="text-sm space-y-0.5">
            <p className="text-xs text-[var(--ofi-stone)]">
              {idx + 1}. {q}
            </p>
            <p className="font-medium text-[var(--ofi-ink)]">
              &ldquo;{match.claimantAnswers[idx] || "No response"}&rdquo;
            </p>
          </div>
        ))}
      </div>

      {match.advisoryEvaluation && (
        <div className="ofi-alert-success space-y-1.5">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                AI advisory check (
                {Math.round(match.advisoryEvaluation.score * 100)}%) — You decide
              </span>
            </span>
            <span className="uppercase">
              {match.advisoryEvaluation.verdict.replace("_", " ")}
            </span>
          </div>
          <p className="text-xs leading-relaxed">
            {match.advisoryEvaluation.summary}
          </p>
        </div>
      )}

      <div>
        <label
          htmlFor="finder-decision-note"
          className="block text-xs font-medium text-[var(--ofi-stone)] mb-1.5"
        >
          Note for owner (optional)
        </label>
        <input
          id="finder-decision-note"
          name="finder-decision-note"
          type="text"
          value={decisionNote}
          onChange={(e) => onDecisionNoteChange(e.target.value)}
          placeholder="Optional message for the owner..."
          className="ofi-input"
        />
      </div>

      <div className="flex flex-wrap gap-3 pt-2 border-t border-[var(--ofi-border)]">
        <button
          type="button"
          disabled={busyAction !== null || switchingPersona !== null}
          onClick={() => void onDecision("approve")}
          className="flex-1 ofi-btn-primary px-5"
        >
          {busyAction === "approve" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Confirm owner &amp; share pickup info</span>
        </button>
        <button
          type="button"
          disabled={busyAction !== null || switchingPersona !== null}
          onClick={() => void onDecision("reject")}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[6px] border border-[var(--ofi-error)]/40 bg-[var(--ofi-surface)] px-4 text-sm font-medium text-[var(--ofi-error-ink)] hover:bg-[var(--ofi-error-container)] cursor-pointer disabled:opacity-60"
        >
          {busyAction === "reject" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <XCircle className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Not a match</span>
        </button>
      </div>
    </div>
  );
}

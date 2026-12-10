"use client";

/**
 * @module components/matches/RecoveryStepper
 * Displays match navigation breadcrumb, caller role pill (with instant Demo role swap),
 * and the 4-stage recovery progress indicator.
 */
import React from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import type { DemoPersona } from "@/config/demo";
import type { MatchRecord } from "@/types";

const STEP_ORDER = [
  { key: "matched", label: "Matched" },
  { key: "answered", label: "Answered" },
  { key: "confirmed", label: "Confirmed" },
  { key: "returned", label: "Returned" },
] as const;

interface RecoveryStepperProps {
  match: MatchRecord;
  isFinder: boolean;
  isClaimant: boolean;
  isDemoUser: boolean;
  canSwitchCounterparty: boolean;
  counterpartyPersona: DemoPersona | null;
  counterpartyAccountLabel?: string;
  counterpartyOwnerName?: string;
  switchingPersona: DemoPersona | null;
  onSwitchPersona: (persona: DemoPersona) => Promise<void>;
}

export function RecoveryStepper({
  match,
  isFinder,
  isClaimant,
  isDemoUser,
  canSwitchCounterparty,
  counterpartyPersona,
  counterpartyAccountLabel,
  counterpartyOwnerName,
  switchingPersona,
  onSwitchPersona,
}: RecoveryStepperProps) {
  const currentStepIdx =
    match.status === "recovered"
      ? 3
      : match.status === "verified"
        ? 2
        : match.status === "verification_submitted" || match.status === "rejected"
          ? 1
          : 0;

  const roleLabel = isFinder
    ? "You are the finder"
    : isClaimant
      ? "You are the owner"
      : "Participant view";

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to dashboard</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-3 py-1 text-xs font-medium text-[var(--ofi-ink)]">
            {roleLabel}
          </span>
          {isDemoUser && (isFinder || isClaimant) && canSwitchCounterparty && counterpartyPersona ? (
            <button
              type="button"
              disabled={switchingPersona !== null}
              onClick={() => void onSwitchPersona(counterpartyPersona)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-3 py-1 text-xs font-medium text-[var(--ofi-secondary-ink)] hover:bg-[var(--ofi-oat-low)] cursor-pointer disabled:cursor-wait"
            >
              {switchingPersona !== null && (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              )}
              <span>
                Switch to {counterpartyAccountLabel || (isFinder ? "Owner" : "Finder")}
              </span>
            </button>
          ) : counterpartyOwnerName ? (
            <span className="rounded-full bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-3 py-1 text-xs text-[var(--ofi-stone)]">
              {isFinder ? "Owner" : "Finder"}: {counterpartyOwnerName}
            </span>
          ) : null}
        </div>
      </header>

      <nav aria-label="Recovery workflow stages" className="ofi-card p-4">
        <ol className="grid grid-cols-4 gap-2 list-none m-0 p-0">
          {STEP_ORDER.map((step, idx) => {
            const completed = idx <= currentStepIdx;
            const isCurrent = idx === currentStepIdx;
            const isRejected = match.status === "rejected" && idx === 2;
            return (
              <li
                key={step.key}
                aria-current={isCurrent ? "step" : undefined}
                className="flex flex-col items-center text-center gap-1.5"
              >
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-mono font-medium ${
                    isRejected
                      ? "bg-[var(--ofi-error-container)] text-[var(--ofi-error-ink)] border border-[var(--ofi-error)]/40"
                      : completed
                        ? "bg-[var(--ofi-primary)] text-white"
                        : "bg-[var(--ofi-oat-low)] text-[var(--ofi-stone)] border border-[var(--ofi-border)]"
                  }`}
                >
                  <span className="sr-only">Step </span>
                  {isRejected ? "!" : idx + 1}
                </div>
                <span
                  className={`text-xs font-medium ${
                    completed ? "text-[var(--ofi-ink)]" : "text-[var(--ofi-stone)]"
                  }`}
                >
                  {isRejected ? "Not confirmed" : step.label}
                </span>
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

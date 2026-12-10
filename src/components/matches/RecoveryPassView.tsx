"use client";

/**
 * @module components/matches/RecoveryPassView
 * Displays verified pickup confirmation progress and the unlocked handoff pass card.
 */
import React from "react";
import Link from "next/link";
import { BadgeCheck, CheckCircle2, Loader2, PackageCheck, Tag } from "lucide-react";
import type { ItemReport, MatchRecord } from "@/types";

interface RecoveryPassViewProps {
  match: MatchRecord;
  itemTitle: string;
  thumbUrl: string | null;
  foundReport: ItemReport | null;
  busyAction: string | null;
  onMarkRecovered: () => Promise<void>;
}

export function RecoveryPassView({
  match,
  itemTitle,
  thumbUrl,
  foundReport,
  busyAction,
  onMarkRecovered,
}: RecoveryPassViewProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <section
        aria-label="Recovery confirmation status"
        className="lg:col-span-7 space-y-6"
      >
        <div className="space-y-3">
          <span className="inline-flex items-center gap-1.5 w-fit px-3 py-1 rounded-full bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)] text-xs font-medium">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>
              {match.status === "recovered"
                ? "Item returned — case complete"
                : "Ownership verified"}
            </span>
          </span>
          <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[var(--ofi-ink)] leading-[1.15]">
            {match.status === "recovered"
              ? `Your ${itemTitle} has been returned.`
              : `Your ${itemTitle} is ready for pickup.`}
          </h1>
          <p className="text-base text-[var(--ofi-stone)] max-w-prose leading-relaxed">
            {match.status === "recovered"
              ? "This recovery case is closed and both posts are marked returned."
              : "Present your reference code and review the finder's pickup instructions on the pass."}
          </p>
        </div>

        <div className="ofi-card p-6 space-y-4">
          <h2 className="text-base font-semibold text-[var(--ofi-ink)]">
            Recovery progress
          </h2>
          <ol className="space-y-4">
            <li className="flex items-start gap-3">
              <CheckCircle2
                className="h-5 w-5 text-[var(--ofi-success)] mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="text-[13px] font-medium text-[var(--ofi-ink)]">
                  Ownership confirmed
                </p>
                <p className="text-sm text-[var(--ofi-stone)]">
                  Answers matched the finder&apos;s private verification log.
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 border-t border-[var(--ofi-border)] pt-4">
              <PackageCheck
                className="h-5 w-5 text-[var(--ofi-primary-ink)] mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <div>
                <p className="text-[13px] font-medium text-[var(--ofi-ink)]">
                  Pickup instructions unlocked
                </p>
                <p className="text-sm text-[var(--ofi-stone)]">
                  {match.finderDecisionNote ||
                    "Verified by finder for safe public handover."}
                </p>
              </div>
            </li>
            <li className="flex items-start gap-3 border-t border-[var(--ofi-border)] pt-4">
              <BadgeCheck
                className={`h-5 w-5 mt-0.5 shrink-0 ${
                  match.status === "recovered"
                    ? "text-[var(--ofi-success)]"
                    : "text-[var(--ofi-stone)]"
                }`}
                aria-hidden="true"
              />
              <div>
                <p className="text-[13px] font-medium text-[var(--ofi-ink)]">
                  {match.status === "recovered"
                    ? "Collected & closed"
                    : "Collect in person & close case"}
                </p>
                <p className="text-sm text-[var(--ofi-stone)]">
                  {match.status === "recovered"
                    ? "Handover completed safely."
                    : "Once handed over, mark the item as returned."}
                </p>
              </div>
            </li>
          </ol>
        </div>
      </section>

      <aside className="lg:col-span-5">
        <div className="ofi-card-muted p-6 lg:p-7 space-y-5">
          <div className="flex items-center gap-4 pb-4 border-b border-[var(--ofi-border)]">
            {thumbUrl ? (
              <img
                src={thumbUrl}
                alt={itemTitle}
                className="w-16 h-16 object-cover rounded-[6px] border border-[var(--ofi-border)] shrink-0"
              />
            ) : (
              <div className="w-16 h-16 rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] flex items-center justify-center text-[var(--ofi-stone)] shrink-0">
                <Tag className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div>
              <span className="text-xs font-medium text-[var(--ofi-stone)]">
                Pickup pass
              </span>
              <h2 className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
                {itemTitle}
              </h2>
            </div>
          </div>

          <dl className="space-y-3.5 text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[13px] font-medium text-[var(--ofi-stone)]">
                Reference code
              </dt>
              <dd className="font-mono text-xs font-medium text-[var(--ofi-ink)] bg-[var(--ofi-surface)] border border-[var(--ofi-border)] px-2.5 py-1 rounded-[4px] tabular-nums">
                {match.casePairCode}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[13px] font-medium text-[var(--ofi-stone)]">
                Location
              </dt>
              <dd className="text-[13px] font-medium text-[var(--ofi-ink)] text-right">
                {foundReport?.locationArea || "Community pickup"}
              </dd>
            </div>
            <div className="pt-3 border-t border-[var(--ofi-border)] space-y-1.5">
              <dt className="text-[13px] font-medium text-[var(--ofi-stone)]">
                Pickup instructions
              </dt>
              <dd className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-3.5 text-sm text-[var(--ofi-ink)]">
                {match.unlockedHandoffInstructions ||
                  "Ownership verified! Coordinate pickup at a safe public spot."}
              </dd>
            </div>
          </dl>

          <div className="pt-2 border-t border-[var(--ofi-border)]">
            {match.status === "verified" ? (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void onMarkRecovered()}
                className="w-full ofi-btn-primary"
              >
                {busyAction === "recover" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Mark item as returned</span>
              </button>
            ) : (
              <Link href="/dashboard" className="w-full ofi-btn-primary">
                Return to dashboard
              </Link>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

"use client";

/**
 * @module components/dashboard/DashboardStats
 * Three-column summary KPI strip showing user's active reports, matches, and confirmed returns.
 */
import React from "react";
import { CheckCircle2, GitCompareArrows, Search } from "lucide-react";

interface DashboardStatsProps {
  totalReports: number;
  activeReports: number;
  totalMatches: number;
  highConfidenceCount: number;
  verifiedOrRecoveredCount: number;
}

export function DashboardStats({
  totalReports,
  activeReports,
  totalMatches,
  highConfidenceCount,
  verifiedOrRecoveredCount,
}: DashboardStatsProps) {
  return (
    <section
      aria-labelledby="account-summary-heading"
      className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch"
    >
      <h2 id="account-summary-heading" className="sr-only">
        Account summary
      </h2>
      <article className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-5 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-medium text-[var(--ofi-stone)]">
            My posts
          </h3>
          <Search className="h-4 w-4 text-[var(--ofi-stone)]" aria-hidden="true" />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="font-serif text-[34px] leading-none font-medium text-[var(--ofi-ink)] tabular-nums">
            {totalReports}
          </span>
          <span className="text-xs text-[var(--ofi-stone)] tabular-nums">
            {activeReports} active
          </span>
        </div>
      </article>

      <article className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-5 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-medium text-[var(--ofi-stone)]">
            Potential matches
          </h3>
          <GitCompareArrows
            className="h-4 w-4 text-[var(--ofi-secondary)]"
            aria-hidden="true"
          />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="font-serif text-[34px] leading-none font-medium text-[var(--ofi-ink)] tabular-nums">
            {totalMatches}
          </span>
          <span className="text-xs text-[var(--ofi-secondary-ink)] tabular-nums">
            {highConfidenceCount} high-confidence
          </span>
        </div>
      </article>

      <article className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-5 flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <h3 className="text-[13px] font-medium text-[var(--ofi-stone)]">
            Verified &amp; returned
          </h3>
          <CheckCircle2
            className="h-4 w-4 text-[var(--ofi-success)]"
            aria-hidden="true"
          />
        </div>
        <div className="flex items-baseline gap-2.5">
          <span className="font-serif text-[34px] leading-none font-medium text-[var(--ofi-ink)] tabular-nums">
            {verifiedOrRecoveredCount}
          </span>
          <span className="text-xs text-[var(--ofi-stone)]">
            Human-confirmed cases
          </span>
        </div>
      </article>
    </section>
  );
}

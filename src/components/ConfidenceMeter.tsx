"use client";

/**
 * @module components/ConfidenceMeter
 * Visualizes weighted confidence, matching engine mode (Gemini AI vs Deterministic),
 * narrative explanation, and an expandable 5-factor breakdown with ARIA progressbars.
 */
import React from "react";
import { CheckCircle2, ChevronDown, Clock, Cpu, Sparkles } from "lucide-react";
import { MATCHING_THRESHOLDS } from "@/config/matching";
import type { MatchingMode, SubScores } from "@/types";

interface ConfidenceMeterProps {
  confidenceScore: number;
  subScores: SubScores;
  matchingMode: MatchingMode;
  explanation?: string;
}

export function ConfidenceMeter({
  confidenceScore,
  subScores,
  matchingMode,
  explanation,
}: ConfidenceMeterProps) {
  const pct = Math.round(confidenceScore * 100);
  const isHigh = confidenceScore >= MATCHING_THRESHOLDS.highConfidence;

  const factors: Array<{ label: string; score: number }> = [
    { label: "Visuals", score: subScores.visual },
    { label: "Description", score: subScores.description },
    { label: "Category", score: subScores.category },
    { label: "Location", score: subScores.location },
    { label: "Time", score: subScores.time },
  ];

  return (
    <section aria-label="AI match confidence analysis" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tabular-nums ${
            isHigh
              ? "bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)]"
              : "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]"
          }`}
        >
          {isHigh ? (
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {pct}% {isHigh ? "Strong match" : "Possible match"}
          </span>
        </span>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            matchingMode === "gemini-ai"
              ? "bg-[var(--ofi-primary)] text-white"
              : "bg-[var(--ofi-oat)] text-[var(--ofi-stone)]"
          }`}
        >
          {matchingMode === "gemini-ai" ? (
            <>
              <Sparkles className="h-3 w-3 opacity-90" aria-hidden="true" />
              <span>Gemini AI match</span>
            </>
          ) : (
            <>
              <Cpu className="h-3 w-3" aria-hidden="true" />
              <span>Standard match</span>
            </>
          )}
        </span>
      </div>

      {explanation && (
        <div className="rounded-[8px] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] p-3.5 text-sm text-[var(--ofi-ink)] leading-relaxed">
          <p>{explanation}</p>
        </div>
      )}

      <details className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] px-3.5 py-2.5 text-xs">
        <summary className="cursor-pointer font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] flex items-center justify-between list-none min-h-[36px]">
          <span>See why AI scored this {pct}%</span>
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </summary>
        <ul className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-3 pb-1 list-none m-0 p-0">
          {factors.map((f) => {
            const factorPct = Math.round(f.score * 100);
            return (
              <li
                key={f.label}
                className="rounded-[6px] bg-[var(--ofi-surface)] border border-[var(--ofi-border)] p-2.5"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ofi-stone)] mb-1.5">
                  <span>{f.label}</span>
                  <span className="font-mono font-medium text-[var(--ofi-ink)] tabular-nums">
                    {factorPct}%
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={`${f.label} similarity score`}
                  aria-valuetext={`${f.label}: ${factorPct}%`}
                  aria-valuenow={factorPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-1.5 w-full rounded-full bg-[var(--ofi-oat)] overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full ${
                      factorPct >= 70
                        ? "bg-[var(--ofi-success)]"
                        : factorPct >= 40
                          ? "bg-[var(--ofi-warning)]"
                          : "bg-[var(--ofi-outline)]"
                    }`}
                    style={{ width: `${factorPct}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </details>
    </section>
  );
}

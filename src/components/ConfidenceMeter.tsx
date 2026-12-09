"use client";

import React from "react";
import { ChevronDown, Cpu, Sparkles } from "lucide-react";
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
    { label: "Photo & Visuals", score: subScores.visual },
    { label: "Description", score: subScores.description },
    { label: "Category", score: subScores.category },
    { label: "Location", score: subScores.location },
    { label: "Time", score: subScores.time },
  ];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-sm font-mono font-bold tabular-nums ${
            isHigh
              ? "bg-[#ECFDF5] text-[#059669] border border-[#059669]/30"
              : "bg-[#FEF3C7] text-[#B45309] border border-[#D97706]/30"
          }`}
        >
          {pct}% {isHigh ? "Strong Match" : "Possible Match"}
        </span>

        <span
          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-medium border ${
            matchingMode === "gemini-ai"
              ? "bg-[#0F172A] text-white border-[#0F172A]"
              : "bg-[#F3EFE6] text-[#475569] border-[#E7E2D8]"
          }`}
        >
          {matchingMode === "gemini-ai" ? (
            <>
              <Sparkles className="h-3 w-3 text-[#FBBF24]" />
              <span>Gemini AI Match</span>
            </>
          ) : (
            <>
              <Cpu className="h-3 w-3" />
              <span>Standard Match</span>
            </>
          )}
        </span>
      </div>

      {explanation && (
        <div className="rounded-xl bg-[#F3EFE6]/80 border border-[#E7E2D8] p-3.5 text-sm text-[#0F172A] leading-relaxed">
          <p>{explanation}</p>
        </div>
      )}

      <details className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2 text-xs">
        <summary className="cursor-pointer font-medium text-[#475569] hover:text-[#0F172A] flex items-center justify-between list-none">
          <span>See why AI scored this {pct}%</span>
          <ChevronDown className="h-4 w-4" />
        </summary>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-3 pb-1">
          {factors.map((f) => {
            const factorPct = Math.round(f.score * 100);
            return (
              <div
                key={f.label}
                className="rounded-lg bg-white border border-[#E7E2D8] p-2.5"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-[#475569] mb-1.5">
                  <span>{f.label}</span>
                  <span className="font-mono font-semibold text-[#0F172A] tabular-nums">
                    {factorPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#E7E2D8] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      factorPct >= 70
                        ? "bg-[#059669]"
                        : factorPct >= 40
                          ? "bg-[#D97706]"
                          : "bg-[#94A3B8]"
                    }`}
                    style={{ width: `${factorPct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </details>
    </div>
  );
}

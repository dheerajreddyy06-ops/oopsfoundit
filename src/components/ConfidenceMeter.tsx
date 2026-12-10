"use client";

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
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium tabular-nums ${
            isHigh
              ? "border border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
              : "border border-amber-400/30 bg-amber-500/15 text-amber-200"
          }`}
        >
          {isHigh ? (
            <CheckCircle2 className="h-3.5 w-3.5" />
          ) : (
            <Clock className="h-3.5 w-3.5" />
          )}
          <span>
            {pct}% {isHigh ? "Strong match" : "Possible match"}
          </span>
        </span>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            matchingMode === "gemini-ai"
              ? "border border-[#C9BEFF]/30 bg-[#C9BEFF]/15 text-[#E0D9FF]"
              : "border border-white/15 bg-white/10 text-[#D4D4DC]"
          }`}
        >
          {matchingMode === "gemini-ai" ? (
            <>
              <Sparkles className="h-3 w-3 text-[#E6EFEA]" />
              <span>Gemini AI match</span>
            </>
          ) : (
            <>
              <Cpu className="h-3 w-3" />
              <span>Standard match</span>
            </>
          )}
        </span>
      </div>

      {explanation && (
        <div className="rounded-[8px] bg-white/5 border border-white/15 p-3.5 text-sm text-[#ECECF0] leading-relaxed">
          <p>{explanation}</p>
        </div>
      )}

      <details className="rounded-[8px] border border-white/15 bg-[#0D0D11]/80 px-3.5 py-2.5 text-xs">
        <summary className="cursor-pointer font-medium text-[#B8B8BE] hover:text-[#F2F2F5] flex items-center justify-between list-none">
          <span>See why AI scored this {pct}%</span>
          <ChevronDown className="h-4 w-4" />
        </summary>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-3 pb-1">
          {factors.map((f) => {
            const factorPct = Math.round(f.score * 100);
            return (
              <div
                key={f.label}
                className="rounded-[6px] bg-[#17171B] border border-white/15 p-2.5"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-[#B8B8BE] mb-1.5">
                  <span>{f.label}</span>
                  <span className="font-mono font-medium text-[#F2F2F5] tabular-nums">
                    {factorPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      factorPct >= 70
                        ? "bg-[#36D67E]"
                        : factorPct >= 40
                          ? "bg-amber-400"
                          : "bg-white/40"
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

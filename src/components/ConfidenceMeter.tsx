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
              ? "bg-[#E6F0EA] text-[#1B4332]"
              : "bg-[#FDF3D7] text-[#6B4700]"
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
              ? "bg-[#2D4A3E] text-white"
              : "bg-[#EDE7DC] text-[#5C5850]"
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
        <div className="rounded-[8px] bg-[#F5F1E8] border border-[#E4DFD3] p-3.5 text-sm text-[#1F1E1B] leading-relaxed">
          <p>{explanation}</p>
        </div>
      )}

      <details className="rounded-[8px] border border-[#E4DFD3] bg-[#FAF8F4] px-3.5 py-2.5 text-xs">
        <summary className="cursor-pointer font-medium text-[#5C5850] hover:text-[#1F1E1B] flex items-center justify-between list-none">
          <span>See why AI scored this {pct}%</span>
          <ChevronDown className="h-4 w-4" />
        </summary>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-3 pb-1">
          {factors.map((f) => {
            const factorPct = Math.round(f.score * 100);
            return (
              <div
                key={f.label}
                className="rounded-[6px] bg-white border border-[#E4DFD3] p-2.5"
              >
                <div className="flex items-center justify-between text-[11px] font-medium text-[#5C5850] mb-1.5">
                  <span>{f.label}</span>
                  <span className="font-mono font-medium text-[#1F1E1B] tabular-nums">
                    {factorPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#EDE7DC] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      factorPct >= 70
                        ? "bg-[#2D6A4F]"
                        : factorPct >= 40
                          ? "bg-[#9A6700]"
                          : "bg-[#78736A]"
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

"use client";

import React, { useState } from "react";
import { Database, Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { buildSampleFoundCaseInput } from "@/config/demo";
import { createReportAndRunMatching } from "@/services/data-client";

interface SampleCaseSeederProps {
  onSeeded: () => Promise<void>;
}

export function SampleCaseSeeder({ onSeeded }: SampleCaseSeederProps) {
  const { getCallerSession, demoWorkspaceEnabled } = useAuth();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  if (!demoWorkspaceEnabled) return null;

  async function handleSeed() {
    const session = getCallerSession();
    if (!session) return;
    setLoading(true);
    setMessage(null);

    try {
      await createReportAndRunMatching(session, buildSampleFoundCaseInput());

      await onSeeded();
      setMessage(
        "Sample found item added using real persistence and matching rules."
      );
    } catch (err) {
      setMessage(
        err instanceof Error ? err.message : "Could not load sample case."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="rounded-[10px] border border-[#E4DFD3] bg-[#F5F1E8] p-5 space-y-2.5">
      <div className="flex items-center gap-2 text-sm font-semibold text-[#1F1E1B]">
        <Database className="h-4 w-4 text-[#2D4A3E]" aria-hidden="true" />
        <span>Demo controls · Sample item</span>
      </div>
      <p className="text-xs text-[#5C5850] leading-relaxed">
        Add a realistic sample found report (Navy Waxed Canvas Rucksack) under your current account to test matching.
      </p>
      <button
        type="button"
        disabled={loading}
        aria-busy={loading}
        onClick={() => void handleSeed()}
        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-xs font-medium text-[#1F1E1B] hover:bg-[#EDE7DC] transition-colors cursor-pointer disabled:opacity-60"
      >
        {loading ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2D4A3E]" aria-hidden="true" />
            <span>Adding sample item...</span>
          </>
        ) : (
          <span>Load sample found case</span>
        )}
      </button>
      {message && (
        <p role="status" aria-live="polite" className="text-[11px] text-[#2D6A4F]">
          {message}
        </p>
      )}
    </div>
  );
}

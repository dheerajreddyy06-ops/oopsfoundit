"use client";

import React, { useEffect } from "react";
import { Loader2, X } from "lucide-react";
import { FIELD_LIMITS } from "@/config/limits";
import type { ItemReport } from "@/types";

interface ClaimModalProps {
  target: ItemReport;
  claimArea: string;
  claimDesc: string;
  claiming: boolean;
  claimError: string | null;
  onClaimAreaChange: (val: string) => void;
  onClaimDescChange: (val: string) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => Promise<void>;
}

/** Accessible 2-field modal dialog for direct found-item ownership verification. */
export function ClaimModal({
  target,
  claimArea,
  claimDesc,
  claiming,
  claimError,
  onClaimAreaChange,
  onClaimDescChange,
  onClose,
  onSubmit,
}: ClaimModalProps) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !claiming) {
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [claiming, onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-modal-title"
      aria-describedby="claim-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !claiming) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1E1B]/50 p-4"
    >
      <div className="w-full max-w-md rounded-[10px] border border-[#E4DFD3] bg-white p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#7D3926]">
              Ownership check
            </span>
            <h2
              id="claim-modal-title"
              className="font-serif text-2xl font-medium text-[#1F1E1B] mt-0.5"
            >
              Claim: {target.title}
            </h2>
            <p id="claim-modal-desc" className="text-xs text-[#5C5850] mt-1">
              Share whatever you remember so we can unlock the finder&apos;s
              private verification prompt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close claim dialog"
            className="rounded-[6px] p-2 text-[#5C5850] hover:bg-[#F5F1E8] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {claimError && (
          <div
            role="alert"
            className="rounded-[6px] border border-[#A63D2D]/30 bg-[#FAE8E4] p-3 text-xs text-[#7A281C]"
          >
            {claimError}
          </div>
        )}

        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="claim-description"
              className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
            >
              What do you remember about your item? *
            </label>
            <textarea
              id="claim-description"
              name="claim-description"
              rows={3}
              required
              maxLength={FIELD_LIMITS.description}
              value={claimDesc}
              onChange={(e) => onClaimDescChange(e.target.value)}
              placeholder="Color, brand, stickers, wear, or approximate place..."
              className="w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3 py-2 text-sm text-[#1F1E1B] placeholder:text-[#5C5850]/80 focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
            />
          </div>

          <div>
            <label
              htmlFor="claim-location"
              className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
            >
              Where did you lose it? (optional)
            </label>
            <input
              id="claim-location"
              name="claim-location"
              type="text"
              maxLength={FIELD_LIMITS.locationArea}
              value={claimArea}
              onChange={(e) => onClaimAreaChange(e.target.value)}
              placeholder="Leave blank if you aren't sure"
              className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3 py-2 text-sm text-[#1F1E1B] placeholder:text-[#5C5850]/80 focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E4DFD3]">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-xs font-medium text-[#5C5850] hover:bg-[#F5F1E8] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={claiming}
              aria-busy={claiming}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-[6px] bg-[#2D4A3E] px-4 text-xs font-medium text-white hover:bg-[#1E332A] cursor-pointer disabled:opacity-60"
            >
              {claiming && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {claiming ? "Checking..." : "Claim & verify ownership"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

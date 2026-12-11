"use client";

/**
 * @module components/ClaimModal
 * Focus-trapped modal dialog allowing a seeker to initiate direct ownership
 * verification on a public found report with automatic focus restoration.
 */
import React, { useEffect, useRef } from "react";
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
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const firstInputRef = useRef<HTMLTextAreaElement | null>(null);
  const claimingRef = useRef(claiming);
  const onCloseRef = useRef(onClose);

  claimingRef.current = claiming;
  onCloseRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    firstInputRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !claimingRef.current) {
        onCloseRef.current();
        return;
      }
      if (e.key === "Tab" && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      if (previousFocus && typeof previousFocus.focus === "function") {
        previousFocus.focus();
      }
    };
  }, []);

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-md ofi-card p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
              Ownership check
            </span>
            <h2
              id="claim-modal-title"
              className="font-serif text-2xl font-medium text-[var(--ofi-ink)] mt-0.5"
            >
              Claim: {target.title}
            </h2>
            <p id="claim-modal-desc" className="text-xs text-[var(--ofi-stone)] mt-1">
              Share whatever you remember so we can unlock the finder&apos;s
              private verification prompt.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close claim dialog"
            className="rounded-[6px] p-2 text-[var(--ofi-stone)] hover:bg-[var(--ofi-oat-low)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {claimError && (
          <div role="alert" className="ofi-alert-error text-xs">
            {claimError}
          </div>
        )}

        <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor="claim-description"
              className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
            >
              What do you remember about your item? *
            </label>
            <textarea
              ref={firstInputRef}
              id="claim-description"
              name="claim-description"
              rows={3}
              required
              maxLength={FIELD_LIMITS.description}
              value={claimDesc}
              onChange={(e) => onClaimDescChange(e.target.value)}
              placeholder="Color, brand, stickers, wear, or approximate place..."
              className="ofi-input min-h-[84px]"
            />
          </div>

          <div>
            <label
              htmlFor="claim-location"
              className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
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
              className="ofi-input"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--ofi-border)]">
            <button
              type="button"
              onClick={onClose}
              className="ofi-btn-secondary text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={claiming}
              aria-busy={claiming}
              className="ofi-btn-primary text-xs px-4"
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

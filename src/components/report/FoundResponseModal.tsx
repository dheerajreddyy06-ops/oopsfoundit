"use client";

/**
 * @module components/report/FoundResponseModal
 * Accessible modal letting someone who found a listed Lost item submit found details,
 * 2 or more encrypted verification questions, and private pickup instructions directly
 * without creating a duplicate listing or leaving the item card.
 */
import React, { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Loader2, Lock, Plus, Trash2, X } from "lucide-react";
import { FIELD_LIMITS } from "@/config/limits";
import type { ItemReport, PrivateClue } from "@/types";

export interface FoundResponsePayload {
  locationArea: string;
  description: string;
  clues: PrivateClue[];
  handoffInstructions: string;
}

interface FoundResponseModalProps {
  target: ItemReport;
  submitting: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (payload: FoundResponsePayload) => Promise<void>;
}

export function FoundResponseModal({
  target,
  submitting,
  error,
  onClose,
  onSubmit,
}: FoundResponseModalProps) {
  const uid = useId();
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const submittingRef = useRef(submitting);
  const onCloseRef = useRef(onClose);

  submittingRef.current = submitting;
  onCloseRef.current = onClose;

  const [locationArea, setLocationArea] = useState("");
  const [description, setDescription] = useState("");
  const [clues, setClues] = useState<PrivateClue[]>([
    { promptHint: "", expectedDetail: "" },
    { promptHint: "", expectedDetail: "" },
  ]);
  const [handoffInstructions, setHandoffInstructions] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    firstInputRef.current?.focus();

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !submittingRef.current) {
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

  function addClue() {
    if (clues.length >= FIELD_LIMITS.maxClues) return;
    setClues([...clues, { promptHint: "", expectedDetail: "" }]);
  }

  function updateClue(idx: number, field: keyof PrivateClue, val: string) {
    setClues(clues.map((c, i) => (i === idx ? { ...c, [field]: val } : c)));
  }

  function removeClue(idx: number) {
    if (clues.length <= 2) return;
    setClues(clues.filter((_, i) => i !== idx));
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;

    const cleanLocation = locationArea.trim();
    const cleanDescription = description.trim();
    const validClues = clues
      .map((c) => ({
        promptHint: c.promptHint.trim(),
        expectedDetail: c.expectedDetail.trim(),
      }))
      .filter((c) => c.promptHint && c.expectedDetail);

    if (!cleanLocation || !cleanDescription) {
      setLocalError("Please enter where you found the item and a short description.");
      return;
    }
    if (validClues.length < 2) {
      setLocalError(
        "Please add at least 2 private verification questions and answers so the owner can prove ownership."
      );
      return;
    }

    setLocalError(null);
    await onSubmit({
      locationArea: cleanLocation,
      description: cleanDescription,
      clues: validClues,
      handoffInstructions:
        handoffInstructions.trim() ||
        "Coordinate pickup at a well-lit public location after verification.",
    });
  }

  const displayedError = error || localError;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="found-modal-title"
      aria-describedby="found-modal-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
    >
      <div
        ref={dialogRef}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto ofi-card p-6 space-y-4 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
              Notify lost-item owner · No duplicate listing
            </span>
            <h2
              id="found-modal-title"
              className="font-serif text-2xl font-medium text-[var(--ofi-ink)] mt-0.5"
            >
              Found: {target.title}
            </h2>
            <p id="found-modal-desc" className="text-xs text-[var(--ofi-stone)] mt-1">
              Share found details and 2+ secret questions right here. We will notify{" "}
              <strong className="text-[var(--ofi-ink)]">{target.ownerName}</strong>{" "}
              privately without creating a duplicate listing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close found item dialog"
            className="rounded-[6px] p-2 text-[var(--ofi-stone)] hover:bg-[var(--ofi-oat-low)] cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {displayedError && (
          <div role="alert" className="ofi-alert-error text-xs">
            {displayedError}
          </div>
        )}

        <form onSubmit={(e) => void handleFormSubmit(e)} className="space-y-4">
          <div>
            <label
              htmlFor={`${uid}-location`}
              className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
            >
              Where did you find it? *
            </label>
            <input
              ref={firstInputRef}
              id={`${uid}-location`}
              name="found-location"
              type="text"
              required
              maxLength={FIELD_LIMITS.locationArea}
              value={locationArea}
              onChange={(e) => setLocationArea(e.target.value)}
              placeholder="e.g., Ground bench near auditorium"
              className="ofi-input"
            />
          </div>

          <div>
            <label
              htmlFor={`${uid}-desc`}
              className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
            >
              Visible condition or details *
            </label>
            <textarea
              id={`${uid}-desc`}
              name="found-description"
              rows={2}
              required
              maxLength={FIELD_LIMITS.description}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Color, general condition, or where it was turned in..."
              className="ofi-input min-h-[72px]"
            />
          </div>

          <fieldset className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-primary-container)] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <legend className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ofi-primary-ink)]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Private questions for the owner (2 or more) *</span>
              </legend>
              {clues.length < FIELD_LIMITS.maxClues && (
                <button
                  type="button"
                  onClick={addClue}
                  className="ofi-btn-secondary min-h-[32px] px-2.5 text-[11px]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  <span>Add question</span>
                </button>
              )}
            </div>

            {clues.map((clue, idx) => (
              <div
                key={idx}
                className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--ofi-stone)]">
                    Question #{idx + 1} *
                  </span>
                  {clues.length > 2 && (
                    <button
                      type="button"
                      onClick={() => removeClue(idx)}
                      className="text-[11px] text-[var(--ofi-error-ink)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  required
                  aria-label={`Verification question ${idx + 1}`}
                  maxLength={FIELD_LIMITS.clueHint}
                  value={clue.promptHint}
                  onChange={(e) => updateClue(idx, "promptHint", e.target.value)}
                  placeholder="e.g., What wallpaper or sticker is on it?"
                  className="ofi-input text-xs py-1.5"
                />
                <input
                  type="text"
                  required
                  aria-label={`Expected secret answer ${idx + 1}`}
                  maxLength={FIELD_LIMITS.clueDetail}
                  value={clue.expectedDetail}
                  onChange={(e) =>
                    updateClue(idx, "expectedDetail", e.target.value)
                  }
                  placeholder="Expected answer (encrypted & hidden)"
                  className="ofi-input text-xs py-1.5"
                />
              </div>
            ))}

            <div>
              <label
                htmlFor={`${uid}-handoff`}
                className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
              >
                Pickup instructions (unlocked only after you approve)
              </label>
              <input
                id={`${uid}-handoff`}
                type="text"
                maxLength={FIELD_LIMITS.handoff}
                value={handoffInstructions}
                onChange={(e) => setHandoffInstructions(e.target.value)}
                placeholder="e.g., Security Desk B or library front counter"
                className="ofi-input text-xs py-1.5"
              />
            </div>
          </fieldset>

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
              disabled={submitting}
              aria-busy={submitting}
              className="ofi-btn-primary text-xs px-4 inline-flex items-center gap-1.5"
            >
              {submitting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>
                {submitting ? "Sealing & notifying..." : "Notify owner privately"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

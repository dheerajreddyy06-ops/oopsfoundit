"use client";

/**
 * @module app/report/found/page
 * Guided Found Item intake flow with encrypted private verification clues,
 * optional handoff instructions, draft persistence, and automated matching.
 */
import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { ImageUploadExtractor } from "@/components/report/ImageUploadExtractor";
import { ReportDetailsFields } from "@/components/report/ReportDetailsFields";
import { useReportDraft } from "@/components/report/useReportDraft";
import { FIELD_LIMITS } from "@/config/limits";
import { createReportAndRunMatching } from "@/services/data-client";
import type { ItemCategory, PrivateClue } from "@/types";
import { toSafeIsoDate } from "@/utils/validation";

const DRAFT_KEY = "lfd_draft_found_v1";

export default function ReportFoundPage() {
  const router = useRouter();
  const {
    user,
    loading: authLoading,
    switchingPersona,
    enterDemoPersona,
    getCallerSession,
    refreshNotifications,
  } = useAuth();

  const {
    title,
    setTitle,
    category,
    setCategory,
    description,
    setDescription,
    locationArea,
    setLocationArea,
    locationLandmark,
    setLocationLandmark,
    eventDate,
    setEventDate,
    imageUrl,
    setImageUrl,
    attributes,
    setAttributes,
    draftRestored,
    clearDraft,
    removeStoredDraft,
  } = useReportDraft(DRAFT_KEY);

  const [clues, setClues] = useState<PrivateClue[]>([
    { promptHint: "", expectedDetail: "" },
  ]);
  const [handoffInstructions, setHandoffInstructions] = useState("");
  const [mediaBusy, setMediaBusy] = useState(false);
  const [submitStage, setSubmitStage] = useState<"idle" | "saving" | "matching">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const submitting = submitStage !== "idle";

  function applyImageSuggestions(
    patch: { title?: string; description?: string; category?: ItemCategory },
    forceOverwrite = false
  ) {
    if (patch.category) setCategory(patch.category);
    if (patch.title && (forceOverwrite || !title.trim())) {
      setTitle(patch.title);
    }
    if (patch.description && (forceOverwrite || !description.trim())) {
      setDescription(patch.description);
    }
  }

  function handleClearDraft() {
    clearDraft(() => {
      setClues([{ promptHint: "", expectedDetail: "" }]);
      setHandoffInstructions("");
      setError(null);
    });
  }

  function addClue() {
    if (clues.length >= FIELD_LIMITS.maxClues) return;
    setClues([...clues, { promptHint: "", expectedDetail: "" }]);
  }

  function updateClue(idx: number, field: keyof PrivateClue, val: string) {
    setClues(clues.map((c, i) => (i === idx ? { ...c, [field]: val } : c)));
  }

  function removeClue(idx: number) {
    if (clues.length <= 1) return;
    setClues(clues.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mediaBusy) {
      setError("Please wait for your photograph upload and visual scan to finish.");
      return;
    }

    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to post a found item.");
      return;
    }

    if (!title.trim() || !locationArea.trim() || !description.trim()) {
      setError("Please fill in the item name, location found, and visible description.");
      return;
    }

    const validClues = clues.filter(
      (c) => c.promptHint.trim() && c.expectedDetail.trim()
    );
    if (validClues.length === 0) {
      setError(
        "Add at least 1 private ownership question + answer so only the real owner can claim it."
      );
      return;
    }

    setError(null);
    setSubmitStage("saving");
    try {
      const { createdMatches } = await createReportAndRunMatching(
        session,
        {
          type: "found",
          title,
          category,
          description,
          imageUrl,
          extractedAttributes: attributes,
          eventDate: toSafeIsoDate(eventDate),
          locationArea,
          locationLandmark,
          clues: validClues,
          handoffInstructions,
        },
        { onProgress: (stage) => setSubmitStage(stage) }
      );

      removeStoredDraft();
      await refreshNotifications();

      if (createdMatches.length > 0) {
        router.push(`/matches/${createdMatches[0].id}`);
      } else {
        router.push("/dashboard?tab=reports");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save your post.");
    } finally {
      setSubmitStage("idle");
    }
  }

  if (authLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="max-w-xl mx-auto px-4 py-16 flex flex-col items-center justify-center gap-3 text-center"
      >
        <Loader2
          className="h-6 w-6 animate-spin text-[var(--ofi-primary-ink)]"
          aria-hidden="true"
        />
        <p className="text-sm text-[var(--ofi-stone)]">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-medium text-[var(--ofi-ink)]">
          Sign in to post a found item
        </h1>
        <p className="text-sm text-[var(--ofi-stone)]">
          Sign in or click Demo mode so your private verification question and pickup details stay encrypted.
        </p>
        <Link href="/auth" className="ofi-btn-primary">
          Sign in / Demo mode
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-10">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-4 space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
                Report · AI Match · Verify
              </span>
              {draftRestored && (
                <span className="inline-flex items-center gap-2 rounded-full bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-3 py-0.5 text-[11px] font-medium text-[var(--ofi-ink)]">
                  <span>Draft restored</span>
                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="text-[var(--ofi-secondary-ink)] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </span>
              )}
            </div>
            <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[var(--ofi-ink)] leading-[1.15]">
              Log an item you found.
            </h1>
            <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
              Share basic visible details and add one private question so only
              the genuine owner can claim it.
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-[6px] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] w-fit"
            role="group"
            aria-label="Report type"
          >
            <Link
              href="/report/lost"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] text-[13px] font-medium"
            >
              I lost an item
            </Link>
            <span
              aria-current="page"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)] text-[13px] font-medium"
            >
              I found an item
            </span>
          </div>

          <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-secondary-container)] px-4 py-3 text-xs text-[var(--ofi-secondary-ink)] flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Keep secret identifying marks and exact pickup instructions out of
              the public description — put them in the private check below.
            </span>
          </div>
        </aside>

        <section
          aria-label="Found item report form"
          className="lg:col-span-8 ofi-card p-6 lg:p-8 space-y-6"
        >
          {user.isDemo && user.demoPersona === "seeker" && (
            <div
              role="status"
              className="ofi-alert-warning flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <span>
                You are currently signed in as <strong>Demo Owner (Alex)</strong>.
                To post a found item that the owner can claim separately, switch
                to <strong>Demo Finder (Maya)</strong> first.
              </span>
              <button
                type="button"
                disabled={switchingPersona !== null}
                onClick={() => void enterDemoPersona("finder")}
                className="ofi-btn-secondary min-h-[34px] px-3 text-xs shrink-0"
              >
                Switch to Demo Finder (Maya)
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="ofi-alert-error">
              {error}
            </div>
          )}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
            <ImageUploadExtractor
              imageUrl={imageUrl}
              attributes={attributes}
              onImageChange={setImageUrl}
              onAttributesChange={setAttributes}
              onSuggestedCategory={setCategory}
              onApplySuggestions={applyImageSuggestions}
              onBusyChange={setMediaBusy}
            />

            <ReportDetailsFields
              prefix="found"
              title={title}
              onTitleChange={setTitle}
              titlePlaceholder="e.g., Navy Wallet with Cards"
              category={category}
              onCategoryChange={setCategory}
              locationArea={locationArea}
              onLocationAreaChange={setLocationArea}
              locationAreaLabel="Where did you find it?"
              locationLandmark={locationLandmark}
              onLocationLandmarkChange={setLocationLandmark}
              locationLandmarkPlaceholder="e.g., Hall 24 desk or coffee kiosk"
              eventDate={eventDate}
              onEventDateChange={setEventDate}
              eventDateLabel="Date & approximate time found"
              description={description}
              onDescriptionChange={setDescription}
              descriptionPlaceholder="Visible color, condition, or general area..."
            />

            {/* Private Ownership Check */}
            <fieldset className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-primary-container)] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ofi-primary-ink)]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Encrypted until you approve ownership</span>
                  </div>
                  <legend className="font-serif text-xl font-medium text-[var(--ofi-ink)] mt-0.5">
                    Private ownership check
                  </legend>
                </div>

                {clues.length < FIELD_LIMITS.maxClues && (
                  <button
                    type="button"
                    onClick={addClue}
                    className="ofi-btn-secondary min-h-[36px] px-3 text-xs"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add question</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {clues.map((clue, idx) => (
                  <fieldset
                    key={idx}
                    className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-4 space-y-3"
                  >
                    <legend className="sr-only">
                      Verification clue {idx + 1}
                    </legend>
                    {clues.length > 1 && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[var(--ofi-stone)]">
                          Question #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeClue(idx)}
                          className="text-xs text-[var(--ofi-error-ink)] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`clue-topic-${idx}`}
                          className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
                        >
                          Question topic for the owner *
                        </label>
                        <input
                          id={`clue-topic-${idx}`}
                          name={`clue-topic-${idx}`}
                          type="text"
                          required
                          maxLength={FIELD_LIMITS.clueHint}
                          value={clue.promptHint}
                          onChange={(e) =>
                            updateClue(idx, "promptHint", e.target.value)
                          }
                          placeholder="e.g., Sticker or mark on the item"
                          className="ofi-input bg-[var(--ofi-bg)]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`clue-answer-${idx}`}
                          className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
                        >
                          Expected answer (hidden from public) *
                        </label>
                        <input
                          id={`clue-answer-${idx}`}
                          name={`clue-answer-${idx}`}
                          type="text"
                          required
                          maxLength={FIELD_LIMITS.clueDetail}
                          value={clue.expectedDetail}
                          onChange={(e) =>
                            updateClue(idx, "expectedDetail", e.target.value)
                          }
                          placeholder="e.g., Small white dot on right side"
                          className="ofi-input bg-[var(--ofi-bg)]"
                        />
                      </div>
                    </div>
                  </fieldset>
                ))}
              </div>

              <div>
                <label
                  htmlFor="found-handoff-instructions"
                  className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
                >
                  Pickup / handover instructions (unlocked only after approval)
                </label>
                <textarea
                  id="found-handoff-instructions"
                  name="found-handoff-instructions"
                  rows={2}
                  maxLength={FIELD_LIMITS.handoff}
                  value={handoffInstructions}
                  onChange={(e) => setHandoffInstructions(e.target.value)}
                  placeholder="e.g., Pick up at Central Hub Desk B or email me at..."
                  className="ofi-input min-h-[68px]"
                />
              </div>
            </fieldset>

            <div className="pt-4 border-t border-[var(--ofi-border)] flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center min-h-[44px] px-3 text-sm font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting || mediaBusy}
                aria-busy={submitting || mediaBusy}
                className="ofi-btn-primary px-6"
              >
                {(submitting || mediaBusy) && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {mediaBusy
                    ? "Waiting for photo scan..."
                    : submitStage === "saving"
                      ? "Step 1/2: Sealing & saving..."
                      : submitStage === "matching"
                        ? "Step 2/2: Scanning AI matches..."
                        : "Post found item"}
                </span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { FIELD_LIMITS } from "@/config/limits";
import { ITEM_CATEGORIES } from "@/config/matching";
import { useReportDraft } from "@/hooks/useReportDraft";
import { createReportAndRunMatching } from "@/services/data-client";
import type { ItemCategory, PrivateClue } from "@/types";
import { toSafeIsoDate } from "@/utils/validation";

const DRAFT_KEY = "lfd_draft_found_v1";

export default function ReportFoundPage() {
  const router = useRouter();
  const { user, loading: authLoading, getCallerSession, refreshNotifications } =
    useAuth();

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
        {
          onProgress: (stage) => setSubmitStage(stage),
        }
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
      <div className="max-w-xl mx-auto px-4 py-16 flex flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#36D67E]" />
        <p className="text-sm text-[#B8B8BE]">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-[#F2F2F5]">
          Sign in to post a found item
        </h1>
        <p className="text-sm text-[#B8B8BE]">
          Sign in or click Demo mode so your private verification question and pickup details stay encrypted.
        </p>
        <Link
          href="/auth"
          className="inline-flex items-center justify-center min-h-[44px] rounded-[8px] bg-[#F4F4F6] px-5 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors"
        >
          Sign in / Demo mode
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-12">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Guided Context */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono font-medium uppercase tracking-wider text-[#C9BEFF]">
                Report · AI Match · Verify
              </span>
              {draftRestored && (
                <span className="inline-flex items-center gap-2 rounded-full bg-white/5 border border-white/15 px-3 py-0.5 text-[11px] font-medium text-[#ECECF0]">
                  <span>Draft restored</span>
                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="text-[#C9BEFF] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </span>
              )}
            </div>
            <h1 className="text-[30px] lg:text-[38px] font-semibold tracking-tight text-[#F2F2F5] leading-[1.15]">
              Log an item you found.
            </h1>
            <p className="text-sm text-[#B8B8BE] leading-relaxed">
              Share basic visible details and add one private question so only
              the genuine owner can claim it.
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-[8px] bg-[#0D0D11]/90 border border-white/15 w-fit"
            role="group"
            aria-label="Report type"
          >
            <Link
              href="/report/lost"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[6px] text-[#B8B8BE] hover:text-white text-[13px] font-medium"
            >
              I lost an item
            </Link>
            <span
              aria-current="page"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[6px] bg-white/15 text-[#F2F2F5] border border-white/20 text-[13px] font-medium"
            >
              I found an item
            </span>
          </div>

          <div className="rounded-[10px] border border-[#C9BEFF]/25 bg-[#C9BEFF]/10 px-4 py-3 text-xs text-[#E0D9FF] flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#C9BEFF]" />
            <span>
              Keep secret identifying marks and exact pickup instructions out of
              the public description — put them in the private check below.
            </span>
          </div>
        </aside>

        {/* Right Guided Form Card */}
        <section className="lg:col-span-8 glass-panel rounded-[14px] p-6 lg:p-8 space-y-6">
          {error && (
            <div
              role="alert"
              className="rounded-[8px] border border-rose-400/35 bg-rose-950/60 p-4 text-sm text-rose-200"
            >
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
              onBusyChange={setMediaBusy}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="found-title"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Item name *
                </label>
                <input
                  id="found-title"
                  name="found-title"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.title}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Black Sony Headphones"
                  className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="found-category"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Category *
                </label>
                <select
                  id="found-category"
                  name="found-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ItemCategory)}
                  className="glass-input min-h-[44px] w-full rounded-[8px] bg-[#0D0D11] px-3.5 py-2 text-sm text-[#ECECF0]"
                >
                  {ITEM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat} className="bg-[#0D0D11] text-[#ECECF0]">
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="found-location-area"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Where did you find it? *
                </label>
                <input
                  id="found-location-area"
                  name="found-location-area"
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.locationArea}
                  value={locationArea}
                  onChange={(e) => setLocationArea(e.target.value)}
                  placeholder="e.g., Central Station"
                  className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="found-location-landmark"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Specific spot / landmark (optional)
                </label>
                <input
                  id="found-location-landmark"
                  name="found-location-landmark"
                  type="text"
                  maxLength={FIELD_LIMITS.locationLandmark}
                  value={locationLandmark}
                  onChange={(e) => setLocationLandmark(e.target.value)}
                  placeholder="e.g., Hall 24 desk or coffee kiosk"
                  className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="found-event-date"
                className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
              >
                Date &amp; approximate time found *
              </label>
              <input
                id="found-event-date"
                name="found-event-date"
                type="datetime-local"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="glass-input min-h-[44px] w-full sm:w-1/2 rounded-[8px] px-3.5 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="found-description"
                className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
              >
                Visible description (save secret details for below) *
              </label>
              <textarea
                id="found-description"
                name="found-description"
                required
                rows={3}
                maxLength={FIELD_LIMITS.description}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Visible color, condition, or general area..."
                className="glass-input w-full rounded-[8px] px-3.5 py-2.5 text-sm"
              />
            </div>

            {/* Private Ownership Check */}
            <fieldset className="rounded-[12px] border border-emerald-400/25 bg-emerald-950/35 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#36D67E]">
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Encrypted until you approve ownership</span>
                  </div>
                  <legend className="text-xl font-semibold text-[#F2F2F5] mt-0.5">
                    Private ownership check
                  </legend>
                </div>

                {clues.length < FIELD_LIMITS.maxClues && (
                  <button
                    type="button"
                    onClick={addClue}
                    className="inline-flex items-center gap-1 min-h-[36px] rounded-[6px] border border-white/20 bg-white/5 px-3 text-xs font-medium text-[#ECECF0] hover:bg-white/10 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Add question</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {clues.map((clue, idx) => (
                  <div
                    key={idx}
                    className="rounded-[8px] border border-white/15 bg-[#0D0D11]/90 p-4 space-y-3"
                  >
                    {clues.length > 1 && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#B8B8BE]">
                          Question #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeClue(idx)}
                          className="text-xs text-rose-300 hover:text-rose-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Remove</span>
                        </button>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor={`clue-topic-${idx}`}
                          className="block text-xs font-medium text-[#B8B8BE] mb-1"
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
                          className="glass-input min-h-[44px] w-full rounded-[6px] px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`clue-answer-${idx}`}
                          className="block text-xs font-medium text-[#B8B8BE] mb-1"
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
                          className="glass-input min-h-[44px] w-full rounded-[6px] px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label
                  htmlFor="found-handoff-instructions"
                  className="block text-xs font-medium text-[#B8B8BE] mb-1"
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
                  className="glass-input w-full rounded-[8px] px-3.5 py-2 text-sm"
                />
              </div>
            </fieldset>

            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center min-h-[44px] px-3 text-sm font-medium text-[#B8B8BE] hover:text-white"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting || mediaBusy}
                aria-busy={submitting || mediaBusy}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-[8px] bg-[#F4F4F6] px-6 py-2.5 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer disabled:opacity-60"
              >
                {(submitting || mediaBusy) && (
                  <Loader2 className="h-4 w-4 animate-spin" />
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

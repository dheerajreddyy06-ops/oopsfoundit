"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Plus, ShieldAlert, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { ITEM_CATEGORIES } from "@/config/matching";
import { createReportAndRunMatching } from "@/services/data-client";
import type { ExtractedAttributes, ItemCategory, PrivateClue } from "@/types";
import { getLocalDateTimeInputValue, toSafeIsoDate } from "@/utils/validation";

const DRAFT_KEY = "lfd_draft_found_v1";

function createDefaultAttributes(): ExtractedAttributes {
  return {
    colors: [],
    material: "",
    brandOrModel: "",
    distinguishingMarks: [],
    summary: "",
    extractionMode: "manual",
  };
}

export default function ReportFoundPage() {
  const router = useRouter();
  const { user, loading: authLoading, getCallerSession, refreshNotifications } =
    useAuth();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Electronics");
  const [description, setDescription] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [locationLandmark, setLocationLandmark] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [attributes, setAttributes] = useState<ExtractedAttributes>(
    createDefaultAttributes
  );

  const [clues, setClues] = useState<PrivateClue[]>([
    { promptHint: "", expectedDetail: "" },
  ]);
  const [handoffInstructions, setHandoffInstructions] = useState("");

  const [draftRestored, setDraftRestored] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [submitStage, setSubmitStage] = useState<"idle" | "saving" | "matching">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const submitting = submitStage !== "idle";

  useEffect(() => {
    let restoredDate = "";
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<{
          title: string;
          category: ItemCategory;
          description: string;
          locationArea: string;
          locationLandmark: string;
          eventDate: string;
        }>;
        if (draft.title) setTitle(draft.title);
        if (draft.category && ITEM_CATEGORIES.includes(draft.category)) {
          setCategory(draft.category);
        }
        if (draft.description) setDescription(draft.description);
        if (draft.locationArea) setLocationArea(draft.locationArea);
        if (draft.locationLandmark) setLocationLandmark(draft.locationLandmark);
        if (
          typeof draft.eventDate === "string" &&
          draft.eventDate.trim() &&
          !Number.isNaN(new Date(draft.eventDate).getTime())
        ) {
          restoredDate = draft.eventDate;
        }
        if (draft.title || draft.description || draft.locationArea) {
          setDraftRestored(true);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setEventDate(restoredDate || getLocalDateTimeInputValue());
      setDraftLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      if (!title && !description && !locationArea && !locationLandmark) {
        localStorage.removeItem(DRAFT_KEY);
        return;
      }
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({
          title,
          category,
          description,
          locationArea,
          locationLandmark,
          eventDate,
        })
      );
    } catch {
      // ignore
    }
  }, [
    category,
    description,
    draftLoaded,
    eventDate,
    locationArea,
    locationLandmark,
    title,
  ]);

  function clearDraft() {
    try {
      localStorage.removeItem(DRAFT_KEY);
    } catch {
      // ignore
    }
    setTitle("");
    setCategory("Electronics");
    setDescription("");
    setLocationArea("");
    setLocationLandmark("");
    setEventDate(getLocalDateTimeInputValue());
    setImageUrl(null);
    setAttributes(createDefaultAttributes());
    setClues([{ promptHint: "", expectedDetail: "" }]);
    setHandoffInstructions("");
    setError(null);
    setDraftRestored(false);
  }

  function addClue() {
    if (clues.length >= 3) return;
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

      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // ignore
      }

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
        <Loader2 className="h-6 w-6 animate-spin text-[#2D4A3E]" />
        <p className="text-sm text-[#5C5850]">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-medium text-[#1F1E1B]">
          Sign in to post a found item
        </h1>
        <p className="text-sm text-[#5C5850]">
          Sign in or click Demo mode so your private verification question and pickup details stay encrypted.
        </p>
        <Link
          href="/auth"
          className="inline-flex items-center justify-center min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-5 text-sm font-medium text-white hover:bg-[#1E332A]"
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
              <span className="text-xs font-medium uppercase tracking-wider text-[#7D3926]">
                Report · AI Match · Verify
              </span>
              {draftRestored && (
                <span className="inline-flex items-center gap-2 rounded-full bg-[#F5F1E8] border border-[#E4DFD3] px-3 py-0.5 text-[11px] font-medium text-[#1F1E1B]">
                  <span>Draft restored</span>
                  <button
                    type="button"
                    onClick={clearDraft}
                    className="text-[#7D3926] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </span>
              )}
            </div>
            <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[#1F1E1B] leading-[1.15]">
              Log an item you found.
            </h1>
            <p className="text-sm text-[#5C5850] leading-relaxed">
              Share basic visible details and add one private question so only
              the genuine owner can claim it.
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-[6px] bg-[#F5F1E8] border border-[#E4DFD3] w-fit"
            role="group"
            aria-label="Report type"
          >
            <Link
              href="/report/lost"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] text-[#5C5850] hover:text-[#1F1E1B] text-[13px] font-medium"
            >
              I lost an item
            </Link>
            <span
              aria-current="page"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] bg-white text-[#1F1E1B] border border-[#E4DFD3] text-[13px] font-medium"
            >
              I found an item
            </span>
          </div>

          <div className="rounded-[8px] border border-[#E4DFD3] bg-[#F7EAE6]/60 px-4 py-3 text-xs text-[#7D3926] flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Keep secret identifying marks and exact pickup instructions out of
              the public description — put them in the private check below.
            </span>
          </div>
        </aside>

        {/* Right Guided Form Card */}
        <section className="lg:col-span-8 bg-white border border-[#E4DFD3] rounded-[10px] p-6 lg:p-8 space-y-6">
          {error && (
            <div className="rounded-[6px] border border-[#A63D2D]/30 bg-[#FAE8E4] p-4 text-sm text-[#7A281C]">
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
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Item name *
                </label>
                <input
                  id="found-title"
                  name="found-title"
                  type="text"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Black Sony Headphones"
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>

              <div>
                <label
                  htmlFor="found-category"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Category *
                </label>
                <select
                  id="found-category"
                  name="found-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ItemCategory)}
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                >
                  {ITEM_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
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
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Where did you find it? *
                </label>
                <input
                  id="found-location-area"
                  name="found-location-area"
                  type="text"
                  required
                  maxLength={200}
                  value={locationArea}
                  onChange={(e) => setLocationArea(e.target.value)}
                  placeholder="e.g., Central Station"
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>

              <div>
                <label
                  htmlFor="found-location-landmark"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Specific spot / landmark (optional)
                </label>
                <input
                  id="found-location-landmark"
                  name="found-location-landmark"
                  type="text"
                  maxLength={300}
                  value={locationLandmark}
                  onChange={(e) => setLocationLandmark(e.target.value)}
                  placeholder="e.g., Hall 24 desk or coffee kiosk"
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="found-event-date"
                className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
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
                className="min-h-[44px] w-full sm:w-1/2 rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] tabular-nums focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
              />
            </div>

            <div>
              <label
                htmlFor="found-description"
                className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
              >
                Visible description (save secret details for below) *
              </label>
              <textarea
                id="found-description"
                name="found-description"
                required
                rows={3}
                maxLength={3000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Visible color, condition, or general area..."
                className="w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2.5 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
              />
            </div>

            {/* Private Ownership Check */}
            <div className="rounded-[8px] border border-[#2D4A3E]/25 bg-[#E6EFEA]/45 p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E332A]">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Encrypted until you approve ownership</span>
                  </div>
                  <h2 className="font-serif text-xl font-medium text-[#1F1E1B] mt-0.5">
                    Private ownership check
                  </h2>
                </div>

                {clues.length < 3 && (
                  <button
                    type="button"
                    onClick={addClue}
                    className="inline-flex items-center gap-1 min-h-[36px] rounded-[6px] border border-[#E4DFD3] bg-white px-3 text-xs font-medium text-[#1F1E1B] hover:bg-[#F5F1E8] cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add question</span>
                  </button>
                )}
              </div>

              <div className="space-y-3">
                {clues.map((clue, idx) => (
                  <div
                    key={idx}
                    className="rounded-[6px] border border-[#E4DFD3] bg-white p-4 space-y-3"
                  >
                    {clues.length > 1 && (
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-[#5C5850]">
                          Question #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeClue(idx)}
                          className="text-xs text-[#A63D2D] inline-flex items-center gap-1 cursor-pointer"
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
                          className="block text-xs font-medium text-[#5C5850] mb-1"
                        >
                          Question topic for the owner *
                        </label>
                        <input
                          id={`clue-topic-${idx}`}
                          name={`clue-topic-${idx}`}
                          type="text"
                          required
                          value={clue.promptHint}
                          onChange={(e) =>
                            updateClue(idx, "promptHint", e.target.value)
                          }
                          placeholder="e.g., Sticker or mark on the item"
                          className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-[#FAF8F4] px-3 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:bg-white focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor={`clue-answer-${idx}`}
                          className="block text-xs font-medium text-[#5C5850] mb-1"
                        >
                          Expected answer (hidden from public) *
                        </label>
                        <input
                          id={`clue-answer-${idx}`}
                          name={`clue-answer-${idx}`}
                          type="text"
                          required
                          value={clue.expectedDetail}
                          onChange={(e) =>
                            updateClue(idx, "expectedDetail", e.target.value)
                          }
                          placeholder="e.g., Small white dot on right side"
                          className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-[#FAF8F4] px-3 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:bg-white focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label
                  htmlFor="found-handoff-instructions"
                  className="block text-xs font-medium text-[#5C5850] mb-1"
                >
                  Pickup / handover instructions (unlocked only after approval)
                </label>
                <textarea
                  id="found-handoff-instructions"
                  name="found-handoff-instructions"
                  rows={2}
                  value={handoffInstructions}
                  onChange={(e) => setHandoffInstructions(e.target.value)}
                  placeholder="e.g., Pick up at Central Hub Desk B or email me at..."
                  className="w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E4DFD3] flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/dashboard"
                className="inline-flex items-center min-h-[44px] px-3 text-sm font-medium text-[#5C5850] hover:text-[#1F1E1B]"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting || mediaBusy}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#1E332A] transition-colors cursor-pointer disabled:opacity-60"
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

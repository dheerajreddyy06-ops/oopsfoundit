"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Plus, PlusCircle, ShieldAlert, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { ITEM_CATEGORIES } from "@/config/matching";
import { createReportAndRunMatching } from "@/services/data-client";
import type { ExtractedAttributes, ItemCategory, PrivateClue } from "@/types";

const DRAFT_KEY = "lfd_draft_found_v1";

export default function ReportFoundPage() {
  const router = useRouter();
  const { user, getCallerSession, refreshNotifications } = useAuth();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Electronics");
  const [description, setDescription] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [locationLandmark, setLocationLandmark] = useState("");
  const [eventDate, setEventDate] = useState(() =>
    new Date().toISOString().slice(0, 16)
  );
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [attributes, setAttributes] = useState<ExtractedAttributes>({
    colors: [],
    material: "",
    brandOrModel: "",
    distinguishingMarks: [],
    summary: "",
    extractionMode: "manual",
  });

  const [clues, setClues] = useState<PrivateClue[]>([
    { promptHint: "", expectedDetail: "" },
  ]);
  const [handoffInstructions, setHandoffInstructions] = useState("");

  const [draftRestored, setDraftRestored] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [submitStage, setSubmitStage] = useState<"idle" | "saving" | "matching">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const submitting = submitStage !== "idle";

  useEffect(() => {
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
        if (draft.category) setCategory(draft.category);
        if (draft.description) setDescription(draft.description);
        if (draft.locationArea) setLocationArea(draft.locationArea);
        if (draft.locationLandmark) setLocationLandmark(draft.locationLandmark);
        if (draft.eventDate) setEventDate(draft.eventDate);
        if (draft.title || draft.description || draft.locationArea) {
          setDraftRestored(true);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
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
      // Save only non-secret public fields in localStorage draft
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
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to post a found item.");
      return;
    }

    const validClues = clues.filter(
      (c) => c.promptHint.trim() && c.expectedDetail.trim()
    );
    if (validClues.length === 0) {
      setError(
        "Add at least 1 quick security question + answer so only the real owner can claim it."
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
          eventDate: new Date(eventDate).toISOString(),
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

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0F172A]">
          Sign in to post a found item
        </h1>
        <p className="text-sm text-[#475569]">
          Sign in or click Demo Mode so your hidden security question and pickup note stay private.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B]"
        >
          Sign In / Demo Mode
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F172A]">
            <PlusCircle className="h-3.5 w-3.5 text-[#D97706]" />
            <span>Found Item</span>
          </span>
          {draftRestored && (
            <span className="inline-flex items-center gap-2 rounded-full bg-[#F3EFE6] border border-[#E7E2D8] px-3 py-1 text-[11px] font-medium text-[#0F172A]">
              <span>Draft restored</span>
              <button
                type="button"
                onClick={clearDraft}
                className="text-[#B45309] hover:underline cursor-pointer"
              >
                Clear
              </button>
            </span>
          )}
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A]">
          What did you find?
        </h1>
        <p className="text-sm text-[#475569]">
          Post what you found and set 1 simple private question so only the real owner can claim it.
        </p>
      </div>

      <div className="rounded-xl border border-[#D97706]/25 bg-[#FEF3C7]/45 px-4 py-3 text-xs text-[#0F172A] flex items-center gap-2.5">
        <ShieldAlert className="h-4 w-4 text-[#B45309] shrink-0" />
        <span>
          Privacy tip: Do not post serial numbers, ID details, phone numbers, or exact pickup spots publicly — put secret clues and pickup details below.
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="found-title"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Item Name *
              </label>
              <input
                id="found-title"
                name="found-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Black Sony Headphones"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="found-category"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Category *
              </label>
              <select
                id="found-category"
                name="found-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ItemCategory)}
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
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
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Where did you find it? *
              </label>
              <input
                id="found-location-area"
                name="found-location-area"
                type="text"
                required
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g. Central Station"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="found-location-landmark"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Specific spot / landmark (optional)
              </label>
              <input
                id="found-location-landmark"
                name="found-location-landmark"
                type="text"
                value={locationLandmark}
                onChange={(e) => setLocationLandmark(e.target.value)}
                placeholder="e.g. Hall 24 desk or coffee kiosk"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="found-event-date"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Approximate time you found it
            </label>
            <input
              id="found-event-date"
              name="found-event-date"
              type="datetime-local"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full sm:w-1/2 rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="found-description"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Short Description (keep secret details hidden below) *
            </label>
            <textarea
              id="found-description"
              name="found-description"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Visible color, condition, or general area..."
              className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
            />
          </div>
        </div>

        <ImageUploadExtractor
          imageUrl={imageUrl}
          attributes={attributes}
          onImageChange={setImageUrl}
          onAttributesChange={setAttributes}
          onSuggestedCategory={setCategory}
        />

        {/* Quick Ownership Check */}
        <div className="rounded-xl border-2 border-[#059669]/30 bg-[#ECFDF5]/40 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#059669]">
                <Lock className="h-3.5 w-3.5" />
                <span>Kept private until you confirm the owner</span>
              </div>
              <h3 className="font-serif text-xl font-semibold text-[#0F172A] mt-0.5">
                Quick Ownership Check
              </h3>
            </div>

            {clues.length < 3 && (
              <button
                type="button"
                onClick={addClue}
                className="inline-flex items-center gap-1 rounded-lg border border-[#059669]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#059669] hover:bg-[#ECFDF5] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add another question</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {clues.map((clue, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-[#E7E2D8] bg-white p-4 space-y-3"
              >
                {clues.length > 1 && (
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[#475569]">
                      Question #{idx + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeClue(idx)}
                      className="text-xs text-[#DC2626] inline-flex items-center gap-1 cursor-pointer"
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
                      className="block text-xs font-medium text-[#475569] mb-1"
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
                      placeholder="e.g. Mark or sticker on the headphones"
                      className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`clue-answer-${idx}`}
                      className="block text-xs font-medium text-[#475569] mb-1"
                    >
                      Correct answer (hidden from public) *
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
                      placeholder="e.g. Small white dot on right side"
                      className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label
              htmlFor="found-handoff-instructions"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Pickup / contact info (shared ONLY after you approve)
            </label>
            <textarea
              id="found-handoff-instructions"
              name="found-handoff-instructions"
              rows={2}
              value={handoffInstructions}
              onChange={(e) => setHandoffInstructions(e.target.value)}
              placeholder="e.g. Pick up at Hall 24 front desk or email me at..."
              className="w-full rounded-lg border border-[#E7E2D8] bg-white px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#059669] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg border border-[#E7E2D8] bg-white px-4 py-2.5 text-sm font-medium text-[#475569] hover:text-[#0F172A]"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {submitStage === "saving"
                ? "Step 1/2: Saving & Sealing..."
                : submitStage === "matching"
                  ? "Step 2/2: Scanning AI Matches..."
                  : "Post Found Item"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}

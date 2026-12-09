"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Plus, PlusCircle, Trash2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { ITEM_CATEGORIES } from "@/config/matching";
import { createReportAndRunMatching } from "@/services/data-client";
import type { ExtractedAttributes, ItemCategory, PrivateClue } from "@/types";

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

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function addClue() {
    if (clues.length >= 3) return;
    setClues([...clues, { promptHint: "", expectedDetail: "" }]);
  }

  function updateClue(idx: number, field: keyof PrivateClue, val: string) {
    setClues(
      clues.map((c, i) => (i === idx ? { ...c, [field]: val } : c))
    );
  }

  function removeClue(idx: number) {
    if (clues.length <= 1) return;
    setClues(clues.filter((_, i) => i !== idx));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to submit a found item report.");
      return;
    }

    const validClues = clues.filter(
      (c) => c.promptHint.trim() && c.expectedDetail.trim()
    );
    if (validClues.length === 0) {
      setError(
        "Add at least 1 private verification clue (topic + secret detail) so real owners can prove ownership."
      );
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const { createdMatches } = await createReportAndRunMatching(session, {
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
      });

      await refreshNotifications();

      if (createdMatches.length > 0) {
        router.push(`/matches/${createdMatches[0].id}`);
      } else {
        router.push("/dashboard?tab=reports");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit found report."
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0F172A]">
          Sign in to report a found item
        </h1>
        <p className="text-sm text-[#475569]">
          Sign in or use the Hackathon Demo Workspace so your private verification clues stay protected under your account.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B]"
        >
          Go to Sign In / Demo Workspace
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#0F172A]">
          <PlusCircle className="h-3.5 w-3.5 text-[#D97706]" />
          <span>Finder Casefile Intake</span>
        </span>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A]">
          Report a Found Item
        </h1>
        <p className="text-sm text-[#475569]">
          Share public discovery details and keep 1–3 private identifying clues sealed for ownership verification.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Found Item Title *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Matte Black Sony WH-1000XM5 Headphones"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Category *
              </label>
              <select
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

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Public Description (avoid revealing secret clues here) *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe visible exterior details, condition, and where it was found..."
              className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Area / Venue *
              </label>
              <input
                type="text"
                required
                value={locationArea}
                onChange={(e) => setLocationArea(e.target.value)}
                placeholder="e.g. Central Station"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Specific Landmark *
              </label>
              <input
                type="text"
                required
                value={locationLandmark}
                onChange={(e) => setLocationLandmark(e.target.value)}
                placeholder="e.g. Platform 3 Bench"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#475569] mb-1">
                Date &amp; Time Found *
              </label>
              <input
                type="datetime-local"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <ImageUploadExtractor
          imageUrl={imageUrl}
          attributes={attributes}
          onImageChange={setImageUrl}
          onAttributesChange={setAttributes}
          onSuggestedCategory={setCategory}
        />

        {/* Private Verification Clues (Hidden from Public) */}
        <div className="rounded-xl border-2 border-[#059669]/30 bg-[#ECFDF5]/40 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#059669]">
                <Lock className="h-3.5 w-3.5" />
                <span>HIDDEN FROM PUBLIC LISTINGS</span>
              </div>
              <h3 className="font-serif text-xl font-semibold text-[#0F172A] mt-0.5">
                Private Ownership Clues (1–3)
              </h3>
              <p className="text-xs text-[#475569]">
                Sealed server-side. Used only to generate non-leaking verification questions for claimants.
              </p>
            </div>

            {clues.length < 3 && (
              <button
                type="button"
                onClick={addClue}
                className="inline-flex items-center gap-1 rounded-lg border border-[#059669]/40 bg-white px-3 py-1.5 text-xs font-semibold text-[#059669] hover:bg-[#ECFDF5] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Clue</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {clues.map((clue, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-[#E7E2D8] bg-white p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold text-[#0F172A]">
                    PRIVATE CLUE #{idx + 1}
                  </span>
                  {clues.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeClue(idx)}
                      className="text-xs text-[#DC2626] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Clue Topic (general category — keep the secret answer on the right) *
                    </label>
                    <input
                      type="text"
                      required
                      value={clue.promptHint}
                      onChange={(e) =>
                        updateClue(idx, "promptHint", e.target.value)
                      }
                      placeholder="e.g. Sticker inside the carrying case"
                      className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#475569] mb-1">
                      Secret Expected Detail *
                    </label>
                    <input
                      type="text"
                      required
                      value={clue.expectedDetail}
                      onChange={(e) =>
                        updateClue(idx, "expectedDetail", e.target.value)
                      }
                      placeholder="e.g. Holographic Saturn rocket sticker"
                      className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#059669] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#475569] mb-1">
              Private Handoff Instructions (Unlocked ONLY after your manual approval)
            </label>
            <textarea
              rows={2}
              value={handoffInstructions}
              onChange={(e) => setHandoffInstructions(e.target.value)}
              placeholder="e.g. Ask for Maya at Central Station Lost & Found Desk B, or email maya.handoff@example.com"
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
              {submitting
                ? "Sealing Clues & Matching..."
                : "Submit Found Report & Scan Matches"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}

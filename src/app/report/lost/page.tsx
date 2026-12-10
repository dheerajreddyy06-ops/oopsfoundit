"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, MapPin, ShieldAlert, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { ITEM_CATEGORIES } from "@/config/matching";
import {
  createReportAndRunMatching,
  listPublicReports,
} from "@/services/data-client";
import type { ExtractedAttributes, ItemCategory, ItemReport } from "@/types";
import { getLocalDateTimeInputValue, toSafeIsoDate } from "@/utils/validation";

const DRAFT_KEY = "lfd_draft_lost_v1";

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

export default function ReportLostPage() {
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

  const [draftRestored, setDraftRestored] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [mediaBusy, setMediaBusy] = useState(false);
  const [submitStage, setSubmitStage] = useState<"idle" | "saving" | "matching">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const [existingFound, setExistingFound] = useState<ItemReport[]>([]);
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
      // ignore storage quota errors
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
    setError(null);
    setDraftRestored(false);
  }

  useEffect(() => {
    let active = true;
    listPublicReports(24)
      .then((items) => {
        if (!active) return;
        setExistingFound(
          items
            .filter(
              (r) =>
                r.type === "found" &&
                r.status !== "recovered" &&
                r.ownerId !== user?.uid
            )
            .slice(0, 3)
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.uid]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (mediaBusy) {
      setError("Please wait for your photograph upload and visual scan to finish.");
      return;
    }

    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to report what you lost.");
      return;
    }

    if (!title.trim() || !locationArea.trim() || !description.trim()) {
      setError("Please fill in the item name, last seen location, and description.");
      return;
    }

    setError(null);
    setSubmitStage("saving");
    try {
      const { createdMatches } = await createReportAndRunMatching(
        session,
        {
          type: "lost",
          title,
          category,
          description,
          imageUrl,
          extractedAttributes: attributes,
          eventDate: toSafeIsoDate(eventDate),
          locationArea,
          locationLandmark,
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
          Sign in to report what you lost
        </h1>
        <p className="text-sm text-[#5C5850]">
          Sign in or click Demo mode so we can alert you as soon as a match is found.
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
        {/* Left Guided Context (matching report_item_reclaim) */}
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
              Tell us what went missing.
            </h1>
            <p className="text-sm text-[#5C5850] leading-relaxed">
              A few clear details help Gemini match your belonging accurately.
              Private verification clues remain hidden until confirmed.
            </p>
          </div>

          {/* Segmented Lost / Found Switcher */}
          <div
            className="inline-flex p-1 rounded-[6px] bg-[#F5F1E8] border border-[#E4DFD3] w-fit"
            role="group"
            aria-label="Report type"
          >
            <span
              aria-current="page"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] bg-white text-[#1F1E1B] border border-[#E4DFD3] text-[13px] font-medium"
            >
              I lost an item
            </span>
            <Link
              href="/report/found"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] text-[#5C5850] hover:text-[#1F1E1B] text-[13px] font-medium"
            >
              I found an item
            </Link>
          </div>

          <div className="rounded-[8px] border border-[#E4DFD3] bg-[#F7EAE6]/60 px-4 py-3 text-xs text-[#7D3926] flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Privacy tip: Never post serial numbers, ID numbers, phone numbers,
              or home addresses publicly.
            </span>
          </div>

          {existingFound.length > 0 && (
            <div className="rounded-[10px] border border-[#E4DFD3] bg-[#F5F1E8] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-base font-medium text-[#1F1E1B]">
                  Already found? Check these first
                </h2>
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#7D3926] hover:underline"
                >
                  <span>Browse all</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="space-y-2">
                {existingFound.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[6px] border border-[#E4DFD3] bg-white p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-medium text-[#1F1E1B] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#5C5850] inline-flex items-center gap-1 mt-0.5 truncate max-w-full">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{item.locationArea}</span>
                      </p>
                    </div>
                    <Link
                      href={`/explore?claim=${encodeURIComponent(item.id)}`}
                      className="shrink-0 inline-flex items-center gap-1 min-h-[36px] rounded-[6px] bg-[#2D4A3E] px-3 text-[11px] font-medium text-white hover:bg-[#1E332A]"
                    >
                      <ShieldCheck className="h-3 w-3" />
                      <span>This is mine</span>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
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
                  htmlFor="lost-title"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Item name *
                </label>
                <input
                  id="lost-title"
                  name="lost-title"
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
                  htmlFor="lost-category"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Category *
                </label>
                <select
                  id="lost-category"
                  name="lost-category"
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
                  htmlFor="lost-location-area"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Last seen location *
                </label>
                <input
                  id="lost-location-area"
                  name="lost-location-area"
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
                  htmlFor="lost-location-landmark"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Specific spot / landmark (optional)
                </label>
                <input
                  id="lost-location-landmark"
                  name="lost-location-landmark"
                  type="text"
                  maxLength={300}
                  value={locationLandmark}
                  onChange={(e) => setLocationLandmark(e.target.value)}
                  placeholder="e.g., Room 24 desk or coffee kiosk"
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lost-event-date"
                className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
              >
                Date &amp; approximate time *
              </label>
              <input
                id="lost-event-date"
                name="lost-event-date"
                type="datetime-local"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="min-h-[44px] w-full sm:w-1/2 rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2 text-sm text-[#1F1E1B] tabular-nums focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
              />
            </div>

            <div>
              <label
                htmlFor="lost-description"
                className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
              >
                Distinctive details *
              </label>
              <textarea
                id="lost-description"
                name="lost-description"
                required
                rows={3}
                maxLength={3000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Color, material, case, or anything helpful..."
                className="w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3.5 py-2.5 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
              />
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
                      ? "Step 1/2: Saving post..."
                      : submitStage === "matching"
                        ? "Step 2/2: Finding matches..."
                        : "Find potential matches"}
                </span>
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Loader2,
  MapPin,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { ITEM_CATEGORIES } from "@/config/matching";
import {
  createReportAndRunMatching,
  listPublicReports,
} from "@/services/data-client";
import type { ExtractedAttributes, ItemCategory, ItemReport } from "@/types";

const DRAFT_KEY = "lfd_draft_lost_v1";

export default function ReportLostPage() {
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

  const [draftRestored, setDraftRestored] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [submitStage, setSubmitStage] = useState<"idle" | "saving" | "matching">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const [existingFound, setExistingFound] = useState<ItemReport[]>([]);
  const submitting = submitStage !== "idle";

  // Restore saved local draft on mount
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

  // Auto-save form draft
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
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to post your lost item.");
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
          eventDate: new Date(eventDate).toISOString(),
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

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0F172A]">
          Sign in to report what you lost
        </h1>
        <p className="text-sm text-[#475569]">
          Sign in or click Demo Mode so we can alert you as soon as a match is found.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-lg bg-[#D97706] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309]"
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
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309]">
            <Search className="h-3.5 w-3.5" />
            <span>Lost Item</span>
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
          What did you lose?
        </h1>
        <p className="text-sm text-[#475569]">
          Share a few quick details. As soon as you post, AI checks found items for matches.
        </p>
      </div>

      <div className="rounded-xl border border-[#D97706]/25 bg-[#FEF3C7]/45 px-4 py-3 text-xs text-[#0F172A] flex items-center gap-2.5">
        <ShieldAlert className="h-4 w-4 text-[#B45309] shrink-0" />
        <span>
          Privacy tip: Do not post serial numbers, ID numbers, phone numbers, or home addresses publicly.
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {existingFound.length > 0 && (
        <section className="rounded-xl border border-[#D97706]/30 bg-[#F3EFE6]/70 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-lg font-semibold text-[#0F172A]">
              Already found? Check these first
            </h2>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] hover:text-[#0F172A]"
            >
              <span>Browse All</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {existingFound.map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-[#E7E2D8] bg-white p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <p className="font-serif text-sm font-semibold text-[#0F172A] line-clamp-1">
                    {item.title}
                  </p>
                  <p className="text-[11px] text-[#475569] inline-flex items-center gap-1 mt-0.5">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{item.locationArea}</span>
                  </p>
                </div>
                <Link
                  href={`/explore?claim=${encodeURIComponent(item.id)}`}
                  className="inline-flex items-center justify-center gap-1 rounded-md bg-[#D97706] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#B45309]"
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>This Is Mine</span>
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}

      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="lost-title"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Item Name *
              </label>
              <input
                id="lost-title"
                name="lost-title"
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
                htmlFor="lost-category"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Category *
              </label>
              <select
                id="lost-category"
                name="lost-category"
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
                htmlFor="lost-location-area"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Where did you lose it? *
              </label>
              <input
                id="lost-location-area"
                name="lost-location-area"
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
                htmlFor="lost-location-landmark"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Specific spot / landmark (optional)
              </label>
              <input
                id="lost-location-landmark"
                name="lost-location-landmark"
                type="text"
                value={locationLandmark}
                onChange={(e) => setLocationLandmark(e.target.value)}
                placeholder="e.g. Room 24 desk or coffee kiosk"
                className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="lost-event-date"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Approximate time you lost it
            </label>
            <input
              id="lost-event-date"
              name="lost-event-date"
              type="datetime-local"
              required
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="w-full sm:w-1/2 rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="lost-description"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Short Description *
            </label>
            <textarea
              id="lost-description"
              name="lost-description"
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Color, case, stickers, or anything helpful..."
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
            className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>
              {submitStage === "saving"
                ? "Step 1/2: Saving Post..."
                : submitStage === "matching"
                  ? "Step 2/2: Scanning AI Matches..."
                  : "Post & Find Matches"}
            </span>
          </button>
        </div>
      </form>
    </div>
  );
}

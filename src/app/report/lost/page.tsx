"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, MapPin, ShieldAlert, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ImageUploadExtractor } from "@/components/ImageUploadExtractor";
import { FIELD_LIMITS, PAGINATION } from "@/config/limits";
import { ITEM_CATEGORIES } from "@/config/matching";
import { useReportDraft } from "@/hooks/useReportDraft";
import {
  createReportAndRunMatching,
  listPublicReports,
} from "@/services/data-client";
import type { ItemCategory, ItemReport } from "@/types";
import { toSafeIsoDate } from "@/utils/validation";

const DRAFT_KEY = "lfd_draft_lost_v1";

export default function ReportLostPage() {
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

  const [mediaBusy, setMediaBusy] = useState(false);
  const [submitStage, setSubmitStage] = useState<"idle" | "saving" | "matching">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const [existingFound, setExistingFound] = useState<ItemReport[]>([]);
  const submitting = submitStage !== "idle";

  useEffect(() => {
    let active = true;
    listPublicReports(PAGINATION.explorePageSize)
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
            .slice(0, PAGINATION.recentPreviewCount)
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
          Sign in to report what you lost
        </h1>
        <p className="text-sm text-[#B8B8BE]">
          Sign in or click Demo mode so we can alert you as soon as a match is found.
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
                    onClick={() => clearDraft(() => setError(null))}
                    className="text-[#C9BEFF] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </span>
              )}
            </div>
            <h1 className="text-[30px] lg:text-[38px] font-semibold tracking-tight text-[#F2F2F5] leading-[1.15]">
              Tell us what went missing.
            </h1>
            <p className="text-sm text-[#B8B8BE] leading-relaxed">
              A few clear details help Gemini match your belonging accurately.
              Private verification clues remain hidden until confirmed.
            </p>
          </div>

          {/* Segmented Lost / Found Switcher */}
          <div
            className="inline-flex p-1 rounded-[8px] bg-[#0D0D11]/90 border border-white/15 w-fit"
            role="group"
            aria-label="Report type"
          >
            <span
              aria-current="page"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[6px] bg-white/15 text-[#F2F2F5] border border-white/20 text-[13px] font-medium"
            >
              I lost an item
            </span>
            <Link
              href="/report/found"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[6px] text-[#B8B8BE] hover:text-white text-[13px] font-medium"
            >
              I found an item
            </Link>
          </div>

          <div className="rounded-[10px] border border-[#C9BEFF]/25 bg-[#C9BEFF]/10 px-4 py-3 text-xs text-[#E0D9FF] flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#C9BEFF]" />
            <span>
              Privacy tip: Never post serial numbers, ID numbers, phone numbers,
              or home addresses publicly.
            </span>
          </div>

          {existingFound.length > 0 && (
            <div className="glass-panel rounded-[14px] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold text-[#F2F2F5]">
                  Already found? Check these first
                </h2>
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#C9BEFF] hover:underline"
                >
                  <span>Browse all</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="space-y-2">
                {existingFound.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[8px] border border-white/15 bg-[#0D0D11]/90 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F2F2F5] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[#B8B8BE] inline-flex items-center gap-1 mt-0.5 truncate max-w-full">
                        <MapPin className="h-3 w-3 shrink-0" />
                        <span className="truncate">{item.locationArea}</span>
                      </p>
                    </div>
                    <Link
                      href={`/explore?claim=${encodeURIComponent(item.id)}`}
                      className="shrink-0 inline-flex items-center gap-1 min-h-[36px] rounded-[6px] bg-[#F4F4F6] px-3 text-[11px] font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors"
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
                  htmlFor="lost-title"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Item name *
                </label>
                <input
                  id="lost-title"
                  name="lost-title"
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
                  htmlFor="lost-category"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Category *
                </label>
                <select
                  id="lost-category"
                  name="lost-category"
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
                  htmlFor="lost-location-area"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Last seen location *
                </label>
                <input
                  id="lost-location-area"
                  name="lost-location-area"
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
                  htmlFor="lost-location-landmark"
                  className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
                >
                  Specific spot / landmark (optional)
                </label>
                <input
                  id="lost-location-landmark"
                  name="lost-location-landmark"
                  type="text"
                  maxLength={FIELD_LIMITS.locationLandmark}
                  value={locationLandmark}
                  onChange={(e) => setLocationLandmark(e.target.value)}
                  placeholder="e.g., Room 24 desk or coffee kiosk"
                  className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="lost-event-date"
                className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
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
                className="glass-input min-h-[44px] w-full sm:w-1/2 rounded-[8px] px-3.5 py-2 text-sm tabular-nums"
              />
            </div>

            <div>
              <label
                htmlFor="lost-description"
                className="block text-[13px] font-medium text-[#ECECF0] mb-1.5"
              >
                Distinctive details *
              </label>
              <textarea
                id="lost-description"
                name="lost-description"
                required
                rows={3}
                maxLength={FIELD_LIMITS.description}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Color, material, case, or anything helpful..."
                className="glass-input w-full rounded-[8px] px-3.5 py-2.5 text-sm"
              />
            </div>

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

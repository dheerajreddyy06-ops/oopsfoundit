"use client";

/**
 * @module app/report/lost/page
 * Guided Lost Item intake flow with automatic draft saving, Gemini visual attribute
 * extraction, opposite-type preview suggestions, and instant match scanning.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Loader2,
  MapPin,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { ImageUploadExtractor } from "@/components/report/ImageUploadExtractor";
import { ReportDetailsFields } from "@/components/report/ReportDetailsFields";
import { useReportDraft } from "@/components/report/useReportDraft";
import { PAGINATION } from "@/config/limits";
import {
  createReportAndRunMatching,
  listPublicReports,
} from "@/services/data-client";
import type { ItemCategory, ItemReport } from "@/types";
import { compareReportsByLatestListing, toSafeIsoDate } from "@/utils/validation";

const DRAFT_KEY = "lfd_draft_lost_v1";

export default function ReportLostPage() {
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

  const [mediaBusy, setMediaBusy] = useState(false);
  const [submitStage, setSubmitStage] = useState<"idle" | "saving" | "matching">(
    "idle"
  );
  const [error, setError] = useState<string | null>(null);
  const [existingFound, setExistingFound] = useState<ItemReport[]>([]);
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
            .sort(compareReportsByLatestListing)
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
          Sign in to report what you lost
        </h1>
        <p className="text-sm text-[var(--ofi-stone)]">
          Sign in or click Demo mode so we can alert you as soon as a match is found.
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
                    onClick={() => clearDraft(() => setError(null))}
                    className="text-[var(--ofi-secondary-ink)] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </span>
              )}
            </div>
            <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[var(--ofi-ink)] leading-[1.15]">
              Tell us what went missing.
            </h1>
            <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
              A few clear details help Gemini match your belonging accurately.
              Private verification clues remain hidden until confirmed.
            </p>
          </div>

          <div
            className="inline-flex p-1 rounded-[6px] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] w-fit"
            role="group"
            aria-label="Report type"
          >
            <span
              aria-current="page"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)] text-[13px] font-medium"
            >
              I lost an item
            </span>
            <Link
              href="/report/found"
              className="inline-flex items-center min-h-[40px] px-4 rounded-[4px] text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] text-[13px] font-medium"
            >
              I found an item
            </Link>
          </div>

          <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-secondary-container)] px-4 py-3 text-xs text-[var(--ofi-secondary-ink)] flex items-start gap-2.5 leading-relaxed">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Privacy tip: Never post serial numbers, ID numbers, phone numbers,
              or home addresses publicly.
            </span>
          </div>

          {existingFound.length > 0 && (
            <div className="ofi-card-muted p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-serif text-base font-medium text-[var(--ofi-ink)]">
                  Already found? Check these first
                </h2>
                <Link
                  href="/explore"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--ofi-secondary-ink)] hover:underline"
                >
                  <span>Browse all</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              <div className="space-y-2">
                {existingFound.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-3 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-serif text-sm font-medium text-[var(--ofi-ink)] truncate">
                        {item.title}
                      </p>
                      <p className="text-[11px] text-[var(--ofi-stone)] inline-flex items-center gap-1 mt-0.5 truncate max-w-full">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.locationArea}</span>
                      </p>
                    </div>
                    <Link
                      href={`/explore?claim=${encodeURIComponent(item.id)}`}
                      className="shrink-0 ofi-btn-primary min-h-[36px] px-3 text-[11px]"
                    >
                      <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                      <span>This is mine</span>
                    </Link>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section
          aria-label="Lost item report form"
          className="lg:col-span-8 ofi-card p-6 lg:p-8 space-y-6"
        >
          {user.isDemo && user.demoPersona === "finder" && (
            <div
              role="status"
              className="ofi-alert-warning flex flex-wrap items-center justify-between gap-3 text-xs"
            >
              <span>
                You are currently signed in as <strong>Demo Finder (Maya)</strong>.
                To report an item you lost and test claiming later, switch to{" "}
                <strong>Demo Owner (Alex)</strong> first.
              </span>
              <button
                type="button"
                disabled={switchingPersona !== null}
                onClick={() => void enterDemoPersona("seeker")}
                className="ofi-btn-secondary min-h-[34px] px-3 text-xs shrink-0"
              >
                Switch to Demo Owner (Alex)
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
              prefix="lost"
              title={title}
              onTitleChange={setTitle}
              titlePlaceholder="e.g., Black Sony Headphones"
              category={category}
              onCategoryChange={setCategory}
              locationArea={locationArea}
              onLocationAreaChange={setLocationArea}
              locationAreaLabel="Last seen location"
              locationLandmark={locationLandmark}
              onLocationLandmarkChange={setLocationLandmark}
              locationLandmarkPlaceholder="e.g., Room 24 desk or coffee kiosk"
              eventDate={eventDate}
              onEventDateChange={setEventDate}
              eventDateLabel="Date & approximate time"
              description={description}
              onDescriptionChange={setDescription}
              descriptionPlaceholder="Color, material, case, or anything helpful..."
            />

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

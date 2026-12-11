"use client";

/**
 * @module components/chat/ChatPublishPanel
 * Inline Lost & Found intake card embedded inside Detective Chatbot replies so users
 * can register a Lost item or a clue-protected Found item directly from chat and make
 * it visible immediately across the home page and Browse ledger.
 */
import React, { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Camera, CheckCircle2, Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { FIELD_LIMITS } from "@/config/limits";
import { ITEM_CATEGORIES } from "@/config/matching";
import {
  attachReportPhoto,
  createReportAndRunMatching,
  uploadImageFile,
} from "@/services/data-client";
import type {
  ExtractedAttributes,
  ItemCategory,
  ItemReport,
  PrivateClue,
  ReportType,
} from "@/types";
import { prepareUploadImageFile } from "@/utils/image-client";

export interface ChatPublishPanelProps {
  defaultType: ReportType;
  initialTitle: string;
  initialCategory: ItemCategory;
  initialDescription: string;
  initialLocationArea: string;
  initialSuggestedQuestion?: string;
  attributes: ExtractedAttributes;
  attachedFile?: File | null;
  initialPreviewUrl?: string;
  onPublished: (report: ItemReport, createdMatchesCount: number) => void;
}

export function ChatPublishPanel({
  defaultType,
  initialTitle,
  initialCategory,
  initialDescription,
  initialLocationArea,
  initialSuggestedQuestion,
  attributes,
  attachedFile,
  initialPreviewUrl,
  onPublished,
}: ChatPublishPanelProps) {
  const uid = useId();
  const {
    user,
    demoWorkspaceEnabled,
    enterDemoPersona,
    getCallerSession,
    refreshNotifications,
  } = useAuth();

  const [reportType, setReportType] = useState<ReportType>(defaultType);
  const [title, setTitle] = useState(initialTitle);
  const [category, setCategory] = useState<ItemCategory>(initialCategory);
  const [locationArea, setLocationArea] = useState(
    initialLocationArea || "Campus / Community area"
  );
  const [description, setDescription] = useState(initialDescription);
  const [clues, setClues] = useState<PrivateClue[]>([
    {
      promptHint:
        initialSuggestedQuestion ||
        "What hidden mark, sticker, or inside detail identifies this item?",
      expectedDetail: "",
    },
    {
      promptHint: "",
      expectedDetail: "",
    },
  ]);
  const [handoffInstructions, setHandoffInstructions] = useState(
    "Coordinate pickup at a well-lit campus spot once approved."
  );
  const [localPhotoFile, setLocalPhotoFile] = useState<File | null>(
    attachedFile || null
  );
  const [localPhotoPreview, setLocalPhotoPreview] = useState<string | null>(
    initialPreviewUrl || null
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [publishedReport, setPublishedReport] = useState<ItemReport | null>(null);
  const [matchCount, setMatchCount] = useState(0);

  const pendingAutoPublishRef = useRef(false);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handlePanelPhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    try {
      const prepared = await prepareUploadImageFile(picked);
      setLocalPhotoFile(prepared.uploadFile);
      setLocalPhotoPreview(prepared.previewUrl);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not attach photo.");
    }
  };

  const handleClueChange = (
    index: number,
    field: keyof PrivateClue,
    value: string
  ) => {
    setClues((prev) =>
      prev.map((c, i) => (i === index ? { ...c, [field]: value } : c))
    );
  };

  const addClue = () => {
    if (clues.length >= FIELD_LIMITS.maxClues) return;
    setClues((prev) => [...prev, { promptHint: "", expectedDetail: "" }]);
  };

  const removeClue = (index: number) => {
    if (clues.length <= 2) return;
    setClues((prev) => prev.filter((_, i) => i !== index));
  };

  const executePublish = async () => {
    const session = getCallerSession();
    if (!session) return;

    const cleanTitle = title.trim();
    const cleanLocation = locationArea.trim();
    const cleanDesc = description.trim();

    if (!cleanTitle || !cleanLocation || !cleanDesc) {
      setError("Please provide an item name, location, and description.");
      return;
    }

    const validClues = clues
      .map((c) => ({
        promptHint: c.promptHint.trim(),
        expectedDetail: c.expectedDetail.trim(),
      }))
      .filter((c) => c.promptHint && c.expectedDetail);

    if (reportType === "found" && validClues.length < 2) {
      setError(
        "Found reports need at least 2 private security questions and expected answers."
      );
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      let imageUrl: string | null = null;
      if (localPhotoFile) {
        const uploaded = await uploadImageFile(session, localPhotoFile);
        imageUrl = uploaded.url;
      }

      const result = await createReportAndRunMatching(session, {
        type: reportType,
        title: cleanTitle,
        category,
        description: cleanDesc,
        imageUrl,
        extractedAttributes: attributes,
        eventDate: new Date().toISOString(),
        locationArea: cleanLocation,
        locationLandmark: "",
        ...(reportType === "found"
          ? {
              clues: validClues,
              handoffInstructions:
                handoffInstructions.trim() ||
                "Coordinate pickup at a well-lit public venue.",
            }
          : {}),
      });

      setPublishedReport(result.report);
      setMatchCount(result.createdMatches.length);
      await refreshNotifications().catch(() => {});
      onPublished(result.report, result.createdMatches.length);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not publish report right now."
      );
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!pendingAutoPublishRef.current || !user) return;
    const session = getCallerSession();
    if (!session) return;
    pendingAutoPublishRef.current = false;
    void executePublish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || publishedReport) return;

    const cleanTitle = title.trim();
    const cleanLocation = locationArea.trim();
    const cleanDesc = description.trim();
    if (!cleanTitle || !cleanLocation || !cleanDesc) {
      setError("Please fill in item name, location, and description.");
      return;
    }
    if (reportType === "found") {
      const validCount = clues.filter(
        (c) => c.promptHint.trim() && c.expectedDetail.trim()
      ).length;
      if (validCount < 2) {
        setError(
          "Please enter at least 2 security questions and expected answers so the owner can verify."
        );
        return;
      }
    }

    if (!user) {
      if (!demoWorkspaceEnabled) {
        setError("Please sign in first to publish a report.");
        return;
      }
      setError(null);
      setSubmitting(true);
      pendingAutoPublishRef.current = true;
      try {
        await enterDemoPersona(reportType === "found" ? "finder" : "seeker");
      } catch (err) {
        pendingAutoPublishRef.current = false;
        setSubmitting(false);
        setError(
          err instanceof Error ? err.message : "Could not start demo session."
        );
      }
      return;
    }

    await executePublish();
  };

  if (publishedReport) {
    const confirmedImg = publishedReport.imageUrl || localPhotoPreview;
    return (
      <div className="mt-2.5 rounded-lg border border-[var(--ofi-success-ink)]/30 bg-[var(--ofi-success-container)] p-3 text-xs space-y-2">
        <div className="flex items-start gap-2.5">
          {confirmedImg && (
            <img
              src={confirmedImg}
              alt={publishedReport.title}
              className="h-12 w-12 rounded-md object-cover border border-[var(--ofi-border)] shrink-0"
            />
          )}
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 font-medium text-[var(--ofi-success-ink)]">
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Published {publishedReport.type === "found" ? "Found" : "Lost"} Report{" "}
                {publishedReport.caseNumber}
              </span>
            </div>
            <p className="text-[var(--ofi-ink)]">
              <strong>{publishedReport.title}</strong> is now live in the starting
              table and {publishedReport.type === "lost" ? "Lost" : "Found"} items
              page ({matchCount} potential match{matchCount === 1 ? "" : "es"} queued).
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-0.5">
          <Link
            href={`/explore?type=${publishedReport.type}&q=${encodeURIComponent(publishedReport.title)}`}
            className="ofi-btn-primary px-2.5 py-1 text-[11px]"
          >
            View in {publishedReport.type === "lost" ? "Lost" : "Found"} items page
          </Link>
          <Link
            href="/dashboard"
            className="ofi-btn-secondary px-2.5 py-1 text-[11px]"
          >
            Open Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-2.5 rounded-lg border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-3 text-xs space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="font-medium text-[var(--ofi-ink)]">
          Publish directly from chat
        </span>
        <div
          role="group"
          aria-label="Choose report type"
          className="inline-flex rounded-[4px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-0.5"
        >
          <button
            type="button"
            onClick={() => setReportType("lost")}
            className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
              reportType === "lost"
                ? "bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)]"
                : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
            }`}
          >
            Lost item
          </button>
          <button
            type="button"
            onClick={() => setReportType("found")}
            className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium transition-colors ${
              reportType === "found"
                ? "bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)]"
                : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
            }`}
          >
            Found item
          </button>
        </div>
      </div>

      <div className="rounded-md border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-2 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          {localPhotoPreview ? (
            <img
              src={localPhotoPreview}
              alt="Selected item photo preview"
              className="h-10 w-10 rounded object-cover border border-[var(--ofi-border)] shrink-0"
            />
          ) : (
            <span className="h-10 w-10 rounded border border-dashed border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] flex items-center justify-center text-[var(--ofi-stone)] shrink-0">
              <Camera className="h-4 w-4" aria-hidden="true" />
            </span>
          )}
          <div className="min-w-0">
            <label
              htmlFor={`${uid}-photo`}
              className="block font-medium text-[var(--ofi-ink)] truncate"
            >
              Photo for this {reportType} item
            </label>
            <p className="text-[11px] text-[var(--ofi-stone)] truncate">
              {localPhotoPreview
                ? "Saves only to this item when published"
                : "Optional — saved only to this item"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={photoInputRef}
            id={`${uid}-photo`}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={handlePanelPhotoSelect}
          />
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="rounded-[4px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] px-2.5 py-1 text-[11px] font-medium text-[var(--ofi-ink)] hover:bg-[var(--ofi-primary-container)] hover:text-[var(--ofi-primary-ink)] transition-colors"
          >
            {localPhotoPreview ? "Change photo" : "Upload photo"}
          </button>
          {localPhotoPreview && (
            <button
              type="button"
              onClick={() => {
                setLocalPhotoFile(null);
                setLocalPhotoPreview(null);
              }}
              className="rounded-[4px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-2 py-1 text-[11px] text-[var(--ofi-stone)] hover:text-[var(--ofi-error-ink)]"
            >
              Remove
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <div className="space-y-1">
          <label htmlFor={`${uid}-title`} className="block font-medium text-[var(--ofi-ink)]">
            Item name *
          </label>
          <input
            id={`${uid}-title`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={FIELD_LIMITS.title}
            required
            placeholder="e.g. Black Sony headphones"
            className="ofi-input text-xs py-1.5"
          />
        </div>
        <div className="space-y-1">
          <label htmlFor={`${uid}-category`} className="block font-medium text-[var(--ofi-ink)]">
            Category *
          </label>
          <select
            id={`${uid}-category`}
            value={category}
            onChange={(e) => setCategory(e.target.value as ItemCategory)}
            className="ofi-input text-xs py-1.5"
          >
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor={`${uid}-location`} className="block font-medium text-[var(--ofi-ink)]">
          {reportType === "found" ? "Where did you find it? *" : "Where did you lose it? *"}
        </label>
        <input
          id={`${uid}-location`}
          value={locationArea}
          onChange={(e) => setLocationArea(e.target.value)}
          maxLength={FIELD_LIMITS.locationArea}
          required
          placeholder="e.g. Library Hall 24"
          className="ofi-input text-xs py-1.5"
        />
      </div>

      <div className="space-y-1">
        <label htmlFor={`${uid}-desc`} className="block font-medium text-[var(--ofi-ink)]">
          Public description *
        </label>
        <textarea
          id={`${uid}-desc`}
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={FIELD_LIMITS.description}
          required
          placeholder="Describe colors, brand, or visible details (keep secret clues private below if Found)"
          className="ofi-input text-xs py-1.5"
        />
      </div>

      {reportType === "found" && (
        <div className="rounded-md border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-medium text-[var(--ofi-primary-ink)]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Private ownership questions (2 or more) *</span>
            </span>
            {clues.length < FIELD_LIMITS.maxClues && (
              <button
                type="button"
                onClick={addClue}
                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--ofi-secondary-ink)] hover:underline"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Add question</span>
              </button>
            )}
          </div>

          {clues.map((clue, idx) => (
            <div key={idx} className="space-y-1.5 pt-1 border-t border-[var(--ofi-border)] first:border-t-0 first:pt-0">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`${uid}-q-${idx}`}
                  className="text-[11px] font-medium text-[var(--ofi-ink)]"
                >
                  Question {idx + 1} for real owner *
                </label>
                {clues.length > 2 && (
                  <button
                    type="button"
                    onClick={() => removeClue(idx)}
                    aria-label={`Remove question ${idx + 1}`}
                    className="text-[var(--ofi-stone)] hover:text-[var(--ofi-error-ink)] p-0.5"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
              <input
                id={`${uid}-q-${idx}`}
                value={clue.promptHint}
                onChange={(e) => handleClueChange(idx, "promptHint", e.target.value)}
                maxLength={FIELD_LIMITS.clueHint}
                required
                placeholder="e.g. What sticker or engraving is on the case?"
                className="ofi-input text-xs py-1"
              />
              <label
                htmlFor={`${uid}-a-${idx}`}
                className="block text-[11px] font-medium text-[var(--ofi-stone)]"
              >
                Expected secret answer (encrypted) *
              </label>
              <input
                id={`${uid}-a-${idx}`}
                value={clue.expectedDetail}
                onChange={(e) => handleClueChange(idx, "expectedDetail", e.target.value)}
                maxLength={FIELD_LIMITS.clueDetail}
                required
                placeholder="e.g. Thor sticker on right cup"
                className="ofi-input text-xs py-1"
              />
            </div>
          ))}

          <div className="space-y-1 pt-1">
            <label
              htmlFor={`${uid}-handoff`}
              className="block text-[11px] font-medium text-[var(--ofi-stone)]"
            >
              Pickup instructions (unlocked only after you approve)
            </label>
            <input
              id={`${uid}-handoff`}
              value={handoffInstructions}
              onChange={(e) => setHandoffInstructions(e.target.value)}
              maxLength={FIELD_LIMITS.handoff}
              className="ofi-input text-xs py-1"
            />
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="text-[11px] text-[var(--ofi-error-ink)] font-medium">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 pt-0.5">
        <button
          type="submit"
          disabled={submitting}
          className="ofi-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
        >
          {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
          <span>
            {reportType === "found"
              ? "Publish Found Report"
              : "Publish Lost Report"}
          </span>
        </button>
        {!user && (
          <Link
            href="/auth"
            className="text-[11px] font-medium text-[var(--ofi-secondary-ink)] hover:underline"
          >
            Sign in with your account
          </Link>
        )}
      </div>
    </form>
  );
}

export interface AttachPhotoToItemBoxProps {
  ownedReports: ItemReport[];
  photoFile: File;
  extractedAttributes?: ExtractedAttributes;
  onAttached: (
    reportId: string,
    imageUrl: string,
    extractedAttributes?: ExtractedAttributes
  ) => void;
}

export function AttachPhotoToItemBox({
  ownedReports,
  photoFile,
  extractedAttributes,
  onAttached,
}: AttachPhotoToItemBoxProps) {
  const uid = useId();
  const { getCallerSession } = useAuth();
  const preferredDefault =
    ownedReports.find((r) => !r.imageUrl)?.id || ownedReports[0]?.id || "";
  const [selectedId, setSelectedId] = useState(preferredDefault);
  const [saving, setSaving] = useState(false);
  const [savedToTitle, setSavedToTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (ownedReports.length === 0) return null;

  const handleSave = async () => {
    const target = ownedReports.find((r) => r.id === selectedId) || ownedReports[0];
    if (!target) return;
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to update your item photo.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await attachReportPhoto(
        session,
        target.id,
        photoFile,
        extractedAttributes
      );
      setSavedToTitle(`${target.caseNumber} · ${target.title}`);
      onAttached(target.id, updated.imageUrl, updated.extractedAttributes);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save photo to that item."
      );
    } finally {
      setSaving(false);
    }
  };

  if (savedToTitle) {
    return (
      <div className="mt-2.5 rounded-lg border border-[var(--ofi-success-ink)]/30 bg-[var(--ofi-success-container)] p-2.5 text-xs flex items-center gap-1.5 text-[var(--ofi-success-ink)] font-medium">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>Saved photo strictly to {savedToTitle} (not any other item).</span>
      </div>
    );
  }

  return (
    <div className="mt-2.5 rounded-lg border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-2.5 text-xs space-y-2">
      <label
        htmlFor={`${uid}-target`}
        className="block font-medium text-[var(--ofi-ink)]"
      >
        Or save this photo directly to one of your existing items
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <select
          id={`${uid}-target`}
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="ofi-input text-xs py-1 flex-1 min-w-[12rem]"
        >
          {ownedReports.map((r) => (
            <option key={r.id} value={r.id}>
              {r.caseNumber} · {r.title} ({r.type === "lost" ? "Lost" : "Found"}
              {r.imageUrl ? " · replace photo" : " · needs photo"})
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="ofi-btn-secondary px-3 py-1.5 text-xs inline-flex items-center gap-1 shrink-0"
        >
          {saving && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
          <span>Save to selected item</span>
        </button>
      </div>
      {error && (
        <p role="alert" className="text-[11px] text-[var(--ofi-error-ink)] font-medium">
          {error}
        </p>
      )}
    </div>
  );
}

"use client";

/**
 * @module components/chat/AttachPhotoToItemBox
 * Inline chat control allowing the owner to attach an uploaded chat photo strictly
 * to one selected existing report without affecting any other listing.
 */
import React, { useId, useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { attachReportPhoto } from "@/services/data-client";
import type { ExtractedAttributes, ItemReport } from "@/types";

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

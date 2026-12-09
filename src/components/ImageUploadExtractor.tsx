"use client";

import React, { useState } from "react";
import { ImagePlus, Loader2, Sparkles, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import {
  analyzeUploadedImage,
  uploadImageFile,
} from "@/services/data-client";
import type { ExtractedAttributes, ItemCategory } from "@/types";

interface ImageUploadExtractorProps {
  imageUrl: string | null;
  attributes: ExtractedAttributes;
  onImageChange: (url: string | null) => void;
  onAttributesChange: (attrs: ExtractedAttributes) => void;
  onSuggestedCategory?: (cat: ItemCategory) => void;
}

export function ImageUploadExtractor({
  imageUrl,
  attributes,
  onImageChange,
  onAttributesChange,
  onSuggestedCategory,
}: ImageUploadExtractorProps) {
  const { getCallerSession } = useAuth();
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newMark, setNewMark] = useState("");

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to upload photographs.");
      return;
    }

    setError(null);
    setStatusMessage(null);
    setUploading(true);

    try {
      const uploaded = await uploadImageFile(session, file);
      onImageChange(uploaded.url);
      setUploading(false);

      setAnalyzing(true);
      const analysis = await analyzeUploadedImage(session, uploaded.url);
      onAttributesChange(analysis.attributes);
      if (
        onSuggestedCategory &&
        analysis.suggestedCategory &&
        analysis.suggestedCategory !== "Other"
      ) {
        onSuggestedCategory(analysis.suggestedCategory);
      }

      setStatusMessage(
        analysis.attributes.extractionMode === "gemini-ai"
          ? "Gemini extracted visual clues from your photograph — review or edit below."
          : "Photograph uploaded. Gemini key not active yet — you can fill visual clues below."
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      setAnalyzing(false);
    }
  }

  function addMark() {
    const clean = newMark.trim();
    if (!clean) return;
    onAttributesChange({
      ...attributes,
      distinguishingMarks: [...attributes.distinguishingMarks, clean],
      extractionMode:
        attributes.extractionMode === "gemini-ai" ? "gemini-ai" : "manual",
    });
    setNewMark("");
  }

  function removeMark(idx: number) {
    onAttributesChange({
      ...attributes,
      distinguishingMarks: attributes.distinguishingMarks.filter(
        (_, i) => i !== idx
      ),
    });
  }

  return (
    <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-semibold text-[#0F172A]">
            Item Photograph &amp; Visual Clues
          </h3>
          <p className="text-xs text-[#475569]">
            JPEG, PNG, or WebP (max 5 MB). Gemini scans uploaded photos for colors, brand, and unique marks.
          </p>
        </div>
        {analyzing && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FEF3C7] px-2.5 py-1 text-xs font-mono text-[#B45309]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Scanning Photo...</span>
          </span>
        )}
      </div>

      {!imageUrl ? (
        <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D97706]/40 bg-[#FAF8F5] hover:bg-[#F3EFE6]/60 px-6 py-8 cursor-pointer transition-colors">
          {uploading ? (
            <Loader2 className="h-8 w-8 text-[#D97706] animate-spin mb-2" />
          ) : (
            <ImagePlus className="h-8 w-8 text-[#D97706] mb-2" />
          )}
          <span className="text-sm font-semibold text-[#0F172A]">
            {uploading ? "Uploading photograph..." : "Click to upload item photograph"}
          </span>
          <span className="text-xs text-[#475569] mt-1">
            Stored securely via Vercel Blob adapter
          </span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFileSelect(e)}
            className="sr-only"
          />
        </label>
      ) : (
        <div className="relative rounded-xl overflow-hidden border border-[#E7E2D8] bg-[#F3EFE6]">
          <img
            src={imageUrl}
            alt="Uploaded item preview"
            className="w-full max-h-64 object-contain bg-[#FAF8F5]"
          />
          <button
            type="button"
            onClick={() => onImageChange(null)}
            aria-label="Remove uploaded image"
            className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#0F172A]/85 text-white hover:bg-[#DC2626] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <p className="rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 px-3 py-2 text-xs text-[#DC2626]">
          {error}
        </p>
      )}

      {statusMessage && (
        <p className="rounded-lg bg-[#F3EFE6] border border-[#E7E2D8] px-3 py-2 text-xs text-[#0F172A] flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#D97706] shrink-0" />
          <span>{statusMessage}</span>
        </p>
      )}

      {/* Editable Visual Attributes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
        <div>
          <label className="block text-xs font-medium text-[#475569] mb-1">
            Primary Colors (comma-separated)
          </label>
          <input
            type="text"
            value={attributes.colors.join(", ")}
            onChange={(e) =>
              onAttributesChange({
                ...attributes,
                colors: e.target.value
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
              })
            }
            placeholder="e.g. Matte Black, Silver"
            className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#475569] mb-1">
            Brand / Model Cues
          </label>
          <input
            type="text"
            value={attributes.brandOrModel}
            onChange={(e) =>
              onAttributesChange({
                ...attributes,
                brandOrModel: e.target.value,
              })
            }
            placeholder="e.g. Sony WH-1000XM5"
            className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-[#475569] mb-1">
            Material / Finish
          </label>
          <input
            type="text"
            value={attributes.material}
            onChange={(e) =>
              onAttributesChange({
                ...attributes,
                material: e.target.value,
              })
            }
            placeholder="e.g. Leatherette, Waxed Canvas"
            className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#475569] mb-1">
          Visible Distinguishing Marks
        </label>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {attributes.distinguishingMarks.map((mark, idx) => (
            <span
              key={`${mark}-${idx}`}
              className="inline-flex items-center gap-1 rounded-md bg-[#F3EFE6] border border-[#E7E2D8] px-2.5 py-1 text-xs font-medium text-[#0F172A]"
            >
              <span>{mark}</span>
              <button
                type="button"
                onClick={() => removeMark(idx)}
                className="text-[#475569] hover:text-[#DC2626] cursor-pointer"
                aria-label={`Remove ${mark}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={newMark}
            onChange={(e) => setNewMark(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addMark();
              }
            }}
            placeholder="Add visible mark (e.g. Scuff on left earcup, Brass buckle)"
            className="flex-1 rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
          />
          <button
            type="button"
            onClick={addMark}
            className="rounded-lg border border-[#E7E2D8] bg-[#F3EFE6] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#E7E2D8] transition-colors cursor-pointer"
          >
            Add Tag
          </button>
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-[#475569] mb-1">
          Visual Summary
        </label>
        <input
          type="text"
          value={attributes.summary}
          onChange={(e) =>
            onAttributesChange({ ...attributes, summary: e.target.value })
          }
          placeholder="Concise visual summary used for AI cross-matching"
          className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
        />
      </div>
    </div>
  );
}

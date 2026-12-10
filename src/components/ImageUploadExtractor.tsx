"use client";

import React, { useRef, useState } from "react";
import {
  ChevronDown,
  ImagePlus,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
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
  const lastFileRef = useRef<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newMark, setNewMark] = useState("");

  async function processFile(file: File) {
    lastFileRef.current = file;
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to upload a photo.");
      return;
    }

    setError(null);
    setStatusMessage("Step 1/2: Uploading photo...");
    setUploading(true);

    try {
      const uploaded = await uploadImageFile(session, file);
      onImageChange(uploaded.url);
      setUploading(false);

      setAnalyzing(true);
      setStatusMessage("Step 2/2: Reading visual clues...");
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
          ? "AI automatically spotted colors & item details from your photo."
          : "Photo uploaded! You can optionally add colors or brand details below."
      );
    } catch (err) {
      setStatusMessage(null);
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      setAnalyzing(false);
    }
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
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

  const detectedChips = [
    ...attributes.colors,
    attributes.brandOrModel,
    attributes.material,
    ...attributes.distinguishingMarks,
  ].filter((v) => v && v.toLowerCase() !== "unknown");

  return (
    <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-serif text-lg font-semibold text-[#0F172A]">
            Add a Photo (Optional)
          </h3>
          <p className="text-xs text-[#475569]">
            AI will automatically read colors, brand, and visible clues to help match your item.
          </p>
        </div>
        {analyzing && (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FEF3C7] px-2.5 py-1 text-xs font-medium text-[#B45309]">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>Reading photo...</span>
          </span>
        )}
      </div>

      {!imageUrl ? (
        <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#D97706]/40 bg-[#FAF8F5] hover:bg-[#F3EFE6]/60 px-6 py-7 cursor-pointer transition-colors">
          {uploading ? (
            <Loader2 className="h-7 w-7 text-[#D97706] animate-spin mb-2" />
          ) : (
            <ImagePlus className="h-7 w-7 text-[#D97706] mb-2" />
          )}
          <span className="text-sm font-semibold text-[#0F172A]">
            {uploading ? "Uploading photo..." : "Click to choose a photo"}
          </span>
          <span className="text-xs text-[#475569] mt-1">
            JPG, PNG, or WebP up to 5 MB
          </span>
          <input
            id="item-photo-upload"
            name="item-photo-upload"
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
            className="w-full max-h-56 object-contain bg-[#FAF8F5]"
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
        <div className="rounded-lg bg-[#FEF2F2] border border-[#DC2626]/30 px-3 py-2 text-xs text-[#DC2626] flex items-center justify-between gap-2">
          <span>{error}</span>
          {lastFileRef.current && (
            <button
              type="button"
              onClick={() => lastFileRef.current && void processFile(lastFileRef.current)}
              className="inline-flex items-center gap-1 rounded-md bg-white border border-[#DC2626]/30 px-2.5 py-1 text-[11px] font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry Upload</span>
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <p className="rounded-lg bg-[#F3EFE6] border border-[#E7E2D8] px-3 py-2 text-xs text-[#0F172A] flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-[#D97706] shrink-0" />
          <span>{statusMessage}</span>
        </p>
      )}

      {detectedChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#475569] mr-1">
            Detected:
          </span>
          {detectedChips.map((chip, idx) => (
            <span
              key={`${chip}-${idx}`}
              className="rounded-md bg-[#FAF8F5] border border-[#E7E2D8] px-2 py-0.5 text-xs font-medium text-[#0F172A]"
            >
              {chip}
            </span>
          ))}
        </div>
      )}

      <details className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-xs">
        <summary className="cursor-pointer font-semibold text-[#475569] hover:text-[#0F172A] flex items-center justify-between list-none">
          <span>Edit AI-detected details (optional)</span>
          <ChevronDown className="h-4 w-4" />
        </summary>

        <div className="pt-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="attr-colors"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Colors
              </label>
              <input
                id="attr-colors"
                name="attr-colors"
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
                placeholder="e.g. Black, Silver"
                className="w-full rounded-lg border border-[#E7E2D8] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="attr-brand"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Brand / Model
              </label>
              <input
                id="attr-brand"
                name="attr-brand"
                type="text"
                value={attributes.brandOrModel}
                onChange={(e) =>
                  onAttributesChange({
                    ...attributes,
                    brandOrModel: e.target.value,
                  })
                }
                placeholder="e.g. Sony WH-1000XM5"
                className="w-full rounded-lg border border-[#E7E2D8] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="attr-material"
                className="block text-xs font-medium text-[#475569] mb-1"
              >
                Material
              </label>
              <input
                id="attr-material"
                name="attr-material"
                type="text"
                value={attributes.material}
                onChange={(e) =>
                  onAttributesChange({
                    ...attributes,
                    material: e.target.value,
                  })
                }
                placeholder="e.g. Leather, Canvas"
                className="w-full rounded-lg border border-[#E7E2D8] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="attr-new-mark"
              className="block text-xs font-medium text-[#475569] mb-1"
            >
              Visible Marks / Stickers
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {attributes.distinguishingMarks.map((mark, idx) => (
                <span
                  key={`${mark}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-md bg-white border border-[#E7E2D8] px-2.5 py-1 text-xs font-medium text-[#0F172A]"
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
                id="attr-new-mark"
                name="attr-new-mark"
                type="text"
                value={newMark}
                onChange={(e) => setNewMark(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addMark();
                  }
                }}
                placeholder="Add visible mark (e.g. Scuff on corner)"
                className="flex-1 rounded-lg border border-[#E7E2D8] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
              />
              <button
                type="button"
                onClick={addMark}
                className="rounded-lg border border-[#E7E2D8] bg-white px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F3EFE6] cursor-pointer"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}

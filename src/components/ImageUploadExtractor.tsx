"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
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
  onBusyChange?: (busy: boolean) => void;
}

export function ImageUploadExtractor({
  imageUrl,
  attributes,
  onImageChange,
  onAttributesChange,
  onSuggestedCategory,
  onBusyChange,
}: ImageUploadExtractorProps) {
  const { getCallerSession } = useAuth();
  const lastFileRef = useRef<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [newMark, setNewMark] = useState("");

  const joinedColors = attributes.colors.join(", ");
  const [colorsInput, setColorsInput] = useState(joinedColors);
  const lastSyncedColorsRef = useRef(joinedColors);

  useEffect(() => {
    if (joinedColors !== lastSyncedColorsRef.current) {
      lastSyncedColorsRef.current = joinedColors;
      setColorsInput(joinedColors);
    }
  }, [joinedColors]);

  useEffect(() => {
    onBusyChange?.(uploading || analyzing);
  }, [uploading, analyzing, onBusyChange]);

  async function processFile(file: File) {
    lastFileRef.current = file;
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to upload a photograph.");
      return;
    }

    setError(null);
    setStatusMessage("Step 1/2: Uploading photograph...");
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
          ? "Visual details extracted — you can review or edit them below."
          : "Photo uploaded. You can optionally add colors or brand details below."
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
    e.target.value = "";
    if (!file) return;
    await processFile(file);
  }

  function handleRemoveImage() {
    onImageChange(null);
    setStatusMessage(null);
    setError(null);
    lastFileRef.current = null;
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
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[#ECECF0]">
          Photograph (optional)
        </span>
        {analyzing && (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-200">
            <Loader2 className="h-3 w-3 animate-spin" />
            <span>Reading photo...</span>
          </span>
        )}
      </div>

      {!imageUrl ? (
        <label
          htmlFor="item-photo-upload"
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const file = e.dataTransfer.files?.[0];
            if (file) void processFile(file);
          }}
          className={`cursor-pointer rounded-[10px] border border-dashed p-6 flex flex-col items-center justify-center text-center gap-1.5 transition-colors ${
            isDragging
              ? "border-[#36D67E] bg-emerald-500/10"
              : "border-white/25 bg-[#0D0D11]/80 hover:bg-white/5 hover:border-white/40"
          }`}
        >
          {uploading ? (
            <Loader2 className="h-6 w-6 text-[#36D67E] animate-spin" />
          ) : (
            <Camera className="h-6 w-6 text-[#C9BEFF]" />
          )}
          <span className="text-[13px] font-medium text-[#F2F2F5]">
            {uploading
              ? "Uploading photograph..."
              : isDragging
                ? "Drop image to upload"
                : "Drop an image here, or browse files"}
          </span>
          <span className="text-xs text-[#B8B8BE]">
            JPG, PNG, or WebP up to 5 MB — helps visual matching.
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
        <div className="relative rounded-[10px] overflow-hidden border border-white/15 bg-[#0D0D11]">
          <img
            src={imageUrl}
            alt="Uploaded item preview"
            className="w-full max-h-56 object-contain"
          />
          <button
            type="button"
            onClick={handleRemoveImage}
            aria-label="Remove uploaded image"
            className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-[#050507]/85 border border-white/20 text-white hover:bg-rose-600 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-[6px] bg-rose-950/60 border border-rose-400/35 px-3 py-2 text-xs text-rose-200 flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          {lastFileRef.current && (
            <button
              type="button"
              onClick={() =>
                lastFileRef.current && void processFile(lastFileRef.current)
              }
              className="inline-flex items-center gap-1 rounded-[4px] bg-white/10 border border-white/20 px-2.5 py-1 text-[11px] font-medium text-rose-100 hover:bg-white/20 cursor-pointer shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Retry upload</span>
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <p
          role="status"
          aria-live="polite"
          className="rounded-[6px] bg-emerald-950/50 border border-emerald-400/30 px-3 py-2 text-xs text-emerald-200 flex items-center gap-2"
        >
          <Sparkles className="h-3.5 w-3.5 text-[#36D67E] shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </p>
      )}

      {detectedChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-[#B8B8BE] mr-1">
            Visual notes:
          </span>
          {detectedChips.map((chip, idx) => (
            <span
              key={`${chip}-${idx}`}
              className="rounded-[4px] bg-white/5 border border-white/15 px-2 py-0.5 text-xs font-medium text-[#ECECF0]"
            >
              {chip}
            </span>
          ))}
        </div>
      )}

      <details className="rounded-[8px] border border-white/15 bg-[#0D0D11]/80 px-3.5 py-2.5 text-xs">
        <summary className="cursor-pointer font-medium text-[#B8B8BE] hover:text-[#F2F2F5] flex items-center justify-between list-none">
          <span>Edit AI-detected details (optional)</span>
          <ChevronDown className="h-4 w-4" />
        </summary>

        <div className="pt-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="attr-colors"
                className="block text-xs font-medium text-[#B8B8BE] mb-1"
              >
                Colors
              </label>
              <input
                id="attr-colors"
                name="attr-colors"
                type="text"
                value={colorsInput}
                onChange={(e) => {
                  const raw = e.target.value;
                  setColorsInput(raw);
                  const parsedColors = raw
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  lastSyncedColorsRef.current = parsedColors.join(", ");
                  onAttributesChange({
                    ...attributes,
                    colors: parsedColors,
                  });
                }}
                onBlur={() => {
                  const normalized = attributes.colors.join(", ");
                  lastSyncedColorsRef.current = normalized;
                  setColorsInput(normalized);
                }}
                placeholder="e.g., Black, Silver"
                className="glass-input min-h-[44px] w-full rounded-[6px] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="attr-brand"
                className="block text-xs font-medium text-[#B8B8BE] mb-1"
              >
                Brand / model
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
                placeholder="e.g., Sony WH-1000XM5"
                className="glass-input min-h-[44px] w-full rounded-[6px] px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="attr-material"
                className="block text-xs font-medium text-[#B8B8BE] mb-1"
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
                placeholder="e.g., Leather, Canvas"
                className="glass-input min-h-[44px] w-full rounded-[6px] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="attr-new-mark"
              className="block text-xs font-medium text-[#B8B8BE] mb-1"
            >
              Visible marks or stickers
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {attributes.distinguishingMarks.map((mark, idx) => (
                <span
                  key={`${mark}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-[4px] bg-white/5 border border-white/15 px-2.5 py-1 text-xs font-medium text-[#ECECF0]"
                >
                  <span>{mark}</span>
                  <button
                    type="button"
                    onClick={() => removeMark(idx)}
                    className="text-[#B8B8BE] hover:text-rose-300 cursor-pointer"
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
                placeholder="Add visible mark (e.g., Scuff on corner)"
                className="glass-input min-h-[44px] flex-1 rounded-[6px] px-3 py-2 text-sm"
              />
              <button
                type="button"
                onClick={addMark}
                className="min-h-[44px] rounded-[6px] border border-white/20 bg-white/5 px-4 text-xs font-medium text-[#ECECF0] hover:bg-white/10 cursor-pointer"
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

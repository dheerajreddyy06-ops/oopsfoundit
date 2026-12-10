"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { DetectedObjectsPanel } from "@/components/report/DetectedObjectsPanel";
import { VisualAttributesEditor } from "@/components/report/VisualAttributesEditor";
import {
  analyzeUploadedImage,
  uploadImageFile,
} from "@/services/data-client";
import type {
  DetectedImageObject,
  ExtractedAttributes,
  ItemCategory,
} from "@/types";

interface ImageUploadExtractorProps {
  imageUrl: string | null;
  attributes: ExtractedAttributes;
  onImageChange: (url: string | null) => void;
  onAttributesChange: (attrs: ExtractedAttributes) => void;
  onSuggestedCategory?: (cat: ItemCategory) => void;
  onApplySuggestions?: (
    patch: { title?: string; description?: string; category?: ItemCategory },
    forceOverwrite?: boolean
  ) => void;
  onBusyChange?: (busy: boolean) => void;
}

export function ImageUploadExtractor({
  imageUrl,
  attributes,
  onImageChange,
  onAttributesChange,
  onSuggestedCategory,
  onApplySuggestions,
  onBusyChange,
}: ImageUploadExtractorProps) {
  const { getCallerSession } = useAuth();
  const lastFileRef = useRef<File | null>(null);
  const previewFallbackRef = useRef<string | null>(null);
  const [previewFallbackUrl, setPreviewFallbackUrl] = useState<string | null>(null);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detectedObjects, setDetectedObjects] = useState<DetectedImageObject[]>([]);
  const [aiSuggestion, setAiSuggestion] = useState<{
    title: string;
    description: string;
    category: ItemCategory;
  }>({ title: "", description: "", category: "Other" });

  useEffect(() => {
    onBusyChange?.(uploading || analyzing);
  }, [uploading, analyzing, onBusyChange]);

  useEffect(() => {
    return () => {
      if (previewFallbackRef.current) {
        URL.revokeObjectURL(previewFallbackRef.current);
      }
    };
  }, []);

  function replacePreviewFallback(nextUrl: string | null) {
    if (previewFallbackRef.current) {
      URL.revokeObjectURL(previewFallbackRef.current);
    }
    previewFallbackRef.current = nextUrl;
    setPreviewFallbackUrl(nextUrl);
  }

  async function processFile(file: File) {
    lastFileRef.current = file;
    replacePreviewFallback(URL.createObjectURL(file));
    setImgLoadFailed(false);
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
      setStatusMessage("Step 2/2: Identifying objects & visual clues...");
      const analysis = await analyzeUploadedImage(session, uploaded.url);
      onAttributesChange(analysis.attributes);
      setDetectedObjects(analysis.detectedObjects);
      setAiSuggestion({
        title: analysis.suggestedTitle,
        description: analysis.suggestedDescription,
        category: analysis.suggestedCategory,
      });

      if (onApplySuggestions) {
        onApplySuggestions(
          {
            title: analysis.suggestedTitle || undefined,
            description: analysis.suggestedDescription || undefined,
            category:
              analysis.suggestedCategory && analysis.suggestedCategory !== "Other"
                ? analysis.suggestedCategory
                : undefined,
          },
          false
        );
      } else if (
        onSuggestedCategory &&
        analysis.suggestedCategory &&
        analysis.suggestedCategory !== "Other"
      ) {
        onSuggestedCategory(analysis.suggestedCategory);
      }

      setStatusMessage(
        analysis.attributes.extractionMode === "gemini-ai"
          ? analysis.detectedObjects.length > 0
            ? `Identified ${analysis.detectedObjects.length} object(s) from your photograph — review verified details below.`
            : "Visual details extracted — you can review or edit them below."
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
    replacePreviewFallback(null);
    setDetectedObjects([]);
    setAiSuggestion({ title: "", description: "", category: "Other" });
    setImgLoadFailed(false);
    setStatusMessage(null);
    setError(null);
    lastFileRef.current = null;
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--ofi-ink)]">
          Photograph (optional)
        </span>
        {analyzing && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ofi-warning-container)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-warning-ink)]">
            <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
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
          className={`cursor-pointer rounded-[8px] border border-dashed p-6 flex flex-col items-center justify-center text-center gap-1.5 transition-colors ${
            isDragging
              ? "border-[var(--ofi-primary)] bg-[var(--ofi-primary-container)]"
              : "border-[var(--ofi-outline)] bg-[var(--ofi-oat-low)] hover:bg-[var(--ofi-oat)]"
          }`}
        >
          {uploading ? (
            <Loader2 className="h-6 w-6 text-[var(--ofi-primary-ink)] animate-spin" aria-hidden="true" />
          ) : (
            <Camera className="h-6 w-6 text-[var(--ofi-primary-ink)]" aria-hidden="true" />
          )}
          <span className="text-[13px] font-medium text-[var(--ofi-ink)]">
            {uploading
              ? "Uploading photograph..."
              : isDragging
                ? "Drop image to upload"
                : "Drop an image here, or browse files"}
          </span>
          <span className="text-xs text-[var(--ofi-stone)]">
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
        <div className="relative rounded-[10px] overflow-hidden border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)]">
          <img
            src={imgLoadFailed && previewFallbackUrl ? previewFallbackUrl : imageUrl}
            alt="Uploaded item preview"
            onError={() => {
              if (!imgLoadFailed) {
                setImgLoadFailed(true);
                setStatusMessage(
                  "Showing local photo preview. Add BLOB_READ_WRITE_TOKEN in Vercel Environment Variables so images persist in cloud storage."
                );
              }
            }}
            className="w-full max-h-56 object-contain"
          />
          <button
            type="button"
            onClick={handleRemoveImage}
            aria-label="Remove uploaded image"
            className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/80 text-white hover:bg-[var(--ofi-error)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="ofi-alert-error text-xs flex items-center justify-between gap-2"
        >
          <span>{error}</span>
          {lastFileRef.current && (
            <button
              type="button"
              onClick={() =>
                lastFileRef.current && void processFile(lastFileRef.current)
              }
              className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--ofi-surface)] border border-[var(--ofi-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--ofi-error-ink)] hover:bg-[var(--ofi-bg)] cursor-pointer shrink-0"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Retry upload</span>
            </button>
          )}
        </div>
      )}

      {statusMessage && (
        <p
          role="status"
          aria-live="polite"
          className="ofi-alert-success text-xs flex items-center gap-2"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </p>
      )}

      <DetectedObjectsPanel
        objects={detectedObjects}
        suggestedTitle={aiSuggestion.title}
        suggestedDescription={aiSuggestion.description}
        suggestedCategory={aiSuggestion.category}
        onApplyToForm={
          onApplySuggestions
            ? (patch) => onApplySuggestions(patch, true)
            : undefined
        }
      />

      <VisualAttributesEditor
        attributes={attributes}
        onAttributesChange={onAttributesChange}
      />
    </div>
  );
}

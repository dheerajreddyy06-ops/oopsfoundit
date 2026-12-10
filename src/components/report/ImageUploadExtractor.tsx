"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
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

const MAX_INLINE_ANALYSIS_DIM = 1280;
const MAX_INLINE_ANALYSIS_BYTES = 2 * 1024 * 1024;

/**
 * Generates a compact JPEG base64 copy client-side so `/api/analyze-image` can
 * inspect visual pixels immediately without waiting on remote CDN propagation.
 */
async function prepareInlineImagePayload(
  file: File
): Promise<{ base64Data: string; mimeType: string } | undefined> {
  try {
    if (typeof document === "undefined") return undefined;

    if (file.size <= MAX_INLINE_ANALYSIS_BYTES && /^image\/(jpeg|png|webp)$/.test(file.type)) {
      const directDataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => reject(new Error("Read failed"));
        reader.readAsDataURL(file);
      });
      const comma = directDataUrl.indexOf(",");
      if (comma > 0) {
        return { base64Data: directDataUrl.slice(comma + 1), mimeType: file.type };
      }
    }

    const bitmap = await createImageBitmap(file);
    const scale = Math.min(
      1,
      MAX_INLINE_ANALYSIS_DIM / Math.max(bitmap.width, bitmap.height)
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return undefined;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const idx = dataUrl.indexOf(",");
    if (idx <= 0) return undefined;
    return { base64Data: dataUrl.slice(idx + 1), mimeType: "image/jpeg" };
  } catch {
    return undefined;
  }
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastFileRef = useRef<File | null>(null);
  const previewFallbackRef = useRef<string | null>(null);
  const [previewFallbackUrl, setPreviewFallbackUrl] = useState<string | null>(null);
  const [imgLoadFailed, setImgLoadFailed] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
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

  async function runImageIdentification(
    targetUrl: string,
    inlinePayload?: { base64Data: string; mimeType: string }
  ) {
    const session = getCallerSession();
    if (!session) {
      setError("Please sign in first to identify this photograph.");
      return;
    }

    setAnalyzing(true);
    setError(null);
    setFallbackReason(null);
    setStatusMessage("Step 2/2: Identifying what this image contains...");

    try {
      const analysis = await analyzeUploadedImage(session, targetUrl, inlinePayload);
      onAttributesChange(analysis.attributes);
      setDetectedObjects(analysis.detectedObjects);
      setFallbackReason(analysis.fallbackReason || null);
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
            ? `Identified ${analysis.detectedObjects.length} object(s) from your photograph — review "What does this image contain?" below.`
            : "Photo scanned — review findings below or enter additional details manually."
          : analysis.fallbackReason ||
            "Photo uploaded. Click Retry identification below or add visual details manually."
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Image analysis failed.";
      setStatusMessage(null);
      setFallbackReason(msg);
      setError(msg);
    } finally {
      setAnalyzing(false);
    }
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
    setFallbackReason(null);
    setDetectedObjects([]);
    setStatusMessage("Step 1/2: Uploading photograph...");
    setUploading(true);

    try {
      const [uploaded, inlinePayload] = await Promise.all([
        uploadImageFile(session, file),
        prepareInlineImagePayload(file),
      ]);
      onImageChange(uploaded.url);
      setUploading(false);

      await runImageIdentification(uploaded.url, inlinePayload);
    } catch (err) {
      setStatusMessage(null);
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
      setAnalyzing(false);
    }
  }

  async function handleRetryIdentify() {
    if (!imageUrl || uploading || analyzing) return;
    const inlinePayload = lastFileRef.current
      ? await prepareInlineImagePayload(lastFileRef.current)
      : undefined;
    await runImageIdentification(imageUrl, inlinePayload);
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
    setFallbackReason(null);
    setImgLoadFailed(false);
    setStatusMessage(null);
    setError(null);
    lastFileRef.current = null;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-[var(--ofi-ink)]">
          Upload a picture (optional)
        </span>
        <div className="flex items-center gap-2">
          {analyzing && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ofi-warning-container)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-warning-ink)]">
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              <span>Reading photo...</span>
            </span>
          )}
          {imageUrl && !uploading && (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="ofi-btn-secondary min-h-[32px] px-2.5 text-xs inline-flex items-center gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Upload another picture</span>
            </button>
          )}
        </div>
      </div>

      <input
        ref={fileInputRef}
        id="item-photo-upload"
        name="item-photo-upload"
        type="file"
        aria-label="Upload item photograph"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => void handleFileSelect(e)}
        className="sr-only"
      />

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
                : "Ask AI to identify: drop an image here or click to upload"}
          </span>
          <span className="text-xs text-[var(--ofi-stone)]">
            JPG, PNG, or WebP up to 5 MB — identifies objects &amp; shows what your image contains below.
          </span>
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
          className={`text-xs flex items-center gap-2 ${
            fallbackReason && detectedObjects.length === 0
              ? "ofi-alert-warning"
              : "ofi-alert-success"
          }`}
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{statusMessage}</span>
        </p>
      )}

      <DetectedObjectsPanel
        hasImage={Boolean(imageUrl)}
        analyzing={analyzing}
        extractionMode={attributes.extractionMode}
        attributesSummary={attributes.summary}
        fallbackReason={fallbackReason}
        objects={detectedObjects}
        suggestedTitle={aiSuggestion.title}
        suggestedDescription={aiSuggestion.description}
        suggestedCategory={aiSuggestion.category}
        onRetryScan={imageUrl ? () => void handleRetryIdentify() : undefined}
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

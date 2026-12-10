"use client";

/**
 * @module components/report/DetectedObjectsPanel
 * Always-visible dialog panel rendered directly underneath an uploaded photo,
 * answering "What does this image contain?" with plain-English object summary,
 * structured verifiable attributes (`Phone`, `Apparel`, `Logo`, `Other`),
 * `[PLACEHOLDER]` badges for unknowns, and retry controls on fallback.
 */
import React from "react";
import {
  AlertCircle,
  Award,
  ChevronDown,
  Loader2,
  Package,
  RotateCcw,
  Shirt,
  Smartphone,
  Sparkles,
} from "lucide-react";
import type { DetectedImageObject, ExtractionMode, ItemCategory } from "@/types";

interface DetectedObjectsPanelProps {
  hasImage: boolean;
  analyzing: boolean;
  extractionMode?: ExtractionMode;
  attributesSummary?: string;
  fallbackReason?: string | null;
  objects: DetectedImageObject[];
  suggestedTitle: string;
  suggestedDescription: string;
  suggestedCategory: ItemCategory;
  onApplyToForm?: (patch: {
    title?: string;
    description?: string;
    category?: ItemCategory;
  }) => void;
  onRetryScan?: () => void;
}

const PLACEHOLDER_TOKEN_RE = /^\[[A-Z0-9_]+\]$/;

const FIELD_LABELS: Record<string, string> = {
  brand: "Brand",
  model: "Model",
  screen_size: "Screen size",
  processor: "Processor",
  storage: "Storage",
  rear_camera: "Rear camera",
  front_camera: "Front camera",
  release_year: "Release year",
  operating_system: "Operating system",
  type: "Apparel type",
  material: "Material",
  primary_colors: "Primary colors",
  visible_logo: "Visible logo",
  pattern: "Pattern",
  style_details: "Style & fit details",
  brand_name: "Brand name",
  logo_type: "Logo type",
  visual_description: "Visual description",
  dominant_colors: "Dominant colors",
  text: "Visible text",
  tagline: "Tagline",
  category: "Category",
  description: "Description",
  visible_text: "Visible text / markings",
};

function ObjectIcon({ type }: { type: DetectedImageObject["object_type"] }) {
  if (type === "Phone") return <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />;
  if (type === "Apparel") return <Shirt className="h-3.5 w-3.5" aria-hidden="true" />;
  if (type === "Logo") return <Award className="h-3.5 w-3.5" aria-hidden="true" />;
  return <Package className="h-3.5 w-3.5" aria-hidden="true" />;
}

function summarizeContainedObject(obj: DetectedImageObject): string {
  const cleanName = PLACEHOLDER_TOKEN_RE.test(obj.identified_name)
    ? obj.object_type === "Phone"
      ? "Phone"
      : obj.object_type === "Apparel"
        ? "Apparel item"
        : obj.object_type === "Logo"
          ? "Logo"
          : "Item"
    : obj.identified_name;

  if (obj.object_type === "Other") {
    const colors = obj.attributes.primary_colors.filter((c) => !PLACEHOLDER_TOKEN_RE.test(c));
    const text = !PLACEHOLDER_TOKEN_RE.test(obj.attributes.visible_text)
      ? obj.attributes.visible_text
      : "";
    const parts = [text, ...colors].filter(Boolean);
    return parts.length > 0 ? `${cleanName} (${parts.join(", ")})` : cleanName;
  }

  if (obj.object_type === "Apparel") {
    const colors = obj.attributes.primary_colors.filter((c) => !PLACEHOLDER_TOKEN_RE.test(c));
    return colors.length > 0 ? `${cleanName} (${colors.join(", ")})` : cleanName;
  }

  if (obj.object_type === "Logo") {
    return `Logo: ${cleanName}`;
  }

  const brand = !PLACEHOLDER_TOKEN_RE.test(obj.attributes.brand) ? obj.attributes.brand : "";
  const model = !PLACEHOLDER_TOKEN_RE.test(obj.attributes.model) ? obj.attributes.model : "";
  const phoneExtra = [brand, model].filter(Boolean).join(" ");
  return phoneExtra && !cleanName.toLowerCase().includes(phoneExtra.toLowerCase())
    ? `${cleanName} (${phoneExtra})`
    : cleanName;
}

export function DetectedObjectsPanel({
  hasImage,
  analyzing,
  extractionMode,
  attributesSummary,
  fallbackReason,
  objects,
  suggestedTitle,
  suggestedDescription,
  suggestedCategory,
  onApplyToForm,
  onRetryScan,
}: DetectedObjectsPanelProps) {
  if (!hasImage && !analyzing && objects.length === 0) return null;

  const plainEnglishItems = objects.map(summarizeContainedObject);
  const statusBadge = analyzing
    ? {
        label: "Identifying image...",
        cls: "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]",
      }
    : objects.length > 0
      ? {
          label: `${objects.length} ${objects.length === 1 ? "object" : "objects"} found`,
          cls: "bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)]",
        }
      : extractionMode === "gemini-ai"
        ? {
            label: "Scan finished",
            cls: "bg-[var(--ofi-oat)] text-[var(--ofi-stone)]",
          }
        : {
            label: "Needs AI retry or manual check",
            cls: "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]",
          };

  return (
    <section
      role="region"
      aria-labelledby="image-contains-heading"
      className="rounded-[10px] border-2 border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-4 space-y-3 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--ofi-primary-ink)] shrink-0" aria-hidden="true" />
          <h2
            id="image-contains-heading"
            className="text-sm font-semibold text-[var(--ofi-ink)]"
          >
            What does this image contain?
          </h2>
          <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!analyzing && onRetryScan && (
            <button
              type="button"
              onClick={onRetryScan}
              className="ofi-btn-secondary min-h-[34px] px-2.5 text-xs inline-flex items-center gap-1"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{objects.length > 0 ? "Re-scan photo" : "Identify image"}</span>
            </button>
          )}

          {onApplyToForm &&
            (suggestedTitle || suggestedDescription || suggestedCategory !== "Other") && (
              <button
                type="button"
                onClick={() =>
                  onApplyToForm({
                    title: suggestedTitle || undefined,
                    description: suggestedDescription || undefined,
                    category: suggestedCategory !== "Other" ? suggestedCategory : undefined,
                  })
                }
                className="ofi-btn-secondary min-h-[34px] px-3 text-xs"
              >
                Fill form from analysis
              </button>
            )}
        </div>
      </div>

      {analyzing ? (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-3.5 flex items-center gap-2.5 text-xs text-[var(--ofi-ink)]"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[var(--ofi-primary-ink)] shrink-0" aria-hidden="true" />
          <span>
            Scanning your photograph with Gemini Vision to describe what it contains...
          </span>
        </div>
      ) : objects.length === 0 ? (
        <div className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-3.5 space-y-2 text-xs">
          <div className="flex items-start gap-2 text-[var(--ofi-ink)]">
            <AlertCircle className="h-4 w-4 text-[var(--ofi-warning-ink)] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed m-0">
              {fallbackReason ||
                attributesSummary ||
                "This image has not been analyzed by AI Vision yet. Click \"Identify image\" above to inspect what this photograph contains, or enter visual details below."}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] px-3.5 py-2.5 space-y-1">
            <p className="text-xs font-medium text-[var(--ofi-ink)] m-0">
              <span className="text-[var(--ofi-secondary-ink)] uppercase tracking-wider text-[11px] font-semibold mr-1.5">
                Contains:
              </span>
              {plainEnglishItems.join(" · ")}
            </p>
            {attributesSummary && (
              <p className="text-xs text-[var(--ofi-stone)] leading-relaxed m-0">
                {attributesSummary}
              </p>
            )}
          </div>

          <ul className="grid grid-cols-1 md:grid-cols-2 gap-3 list-none m-0 p-0">
            {objects.map((obj, idx) => {
              const entries = Object.entries(obj.attributes as unknown as Record<string, unknown>);
              return (
                <li key={`${obj.object_type}-${obj.identified_name}-${idx}`}>
                  <article className="h-full rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] px-2 py-0.5 text-[11px] font-medium">
                          <ObjectIcon type={obj.object_type} />
                          <span>{obj.object_type}</span>
                        </span>
                        <h3 className="font-serif text-base font-medium text-[var(--ofi-ink)] mt-1.5 break-words">
                          {PLACEHOLDER_TOKEN_RE.test(obj.identified_name)
                            ? `Unverified item (${obj.identified_name})`
                            : obj.identified_name}
                        </h3>
                      </div>
                    </div>

                    <dl className="grid grid-cols-1 gap-1.5 text-xs">
                      {entries.map(([key, val]) => {
                        const label = FIELD_LABELS[key] || key.replace(/_/g, " ");
                        const formatted = Array.isArray(val)
                          ? val.join(", ")
                          : typeof val === "string"
                            ? val
                            : String(val ?? "");
                        const isPlaceholder =
                          !formatted ||
                          PLACEHOLDER_TOKEN_RE.test(formatted.trim()) ||
                          formatted
                            .split(",")
                            .every((part) => PLACEHOLDER_TOKEN_RE.test(part.trim()));

                        return (
                          <div
                            key={key}
                            className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 border-t border-[var(--ofi-border)]/60 pt-1.5"
                          >
                            <dt className="text-[var(--ofi-stone)] font-medium shrink-0">
                              {label}
                            </dt>
                            <dd className="text-right break-words m-0">
                              {isPlaceholder ? (
                                <span
                                  title="Could not be verified from photo alone"
                                  className="inline-block rounded-[4px] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--ofi-stone)]"
                                >
                                  {formatted || "[UNKNOWN]"}
                                </span>
                              ) : (
                                <span className="text-[var(--ofi-ink)] font-medium">
                                  {formatted}
                                </span>
                              )}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </article>
                </li>
              );
            })}
          </ul>

          <details className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] px-3 py-2 text-xs">
            <summary className="cursor-pointer font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] flex items-center justify-between list-none min-h-[32px]">
              <span>View structured JSON output</span>
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </summary>
            <pre className="mt-2 max-h-64 overflow-auto rounded-[4px] bg-[var(--ofi-surface)] border border-[var(--ofi-border)] p-3 font-mono text-[11px] text-[var(--ofi-ink)] leading-relaxed whitespace-pre-wrap break-words">
              {JSON.stringify(objects, null, 2)}
            </pre>
          </details>
        </>
      )}
    </section>
  );
}

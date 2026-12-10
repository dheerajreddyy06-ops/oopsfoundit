"use client";

/**
 * @module components/report/DetectedObjectsPanel
 * Accessible summary displaying structured objects identified in an uploaded
 * Lost & Found image (`Phone`, `Apparel`, `Logo`, `Other`) with explicit separation
 * between visually verified attributes and `[PLACEHOLDER]` unknown specs.
 */
import React from "react";
import { Award, ChevronDown, Package, Shirt, Smartphone, Sparkles } from "lucide-react";
import type { DetectedImageObject, ItemCategory } from "@/types";

interface DetectedObjectsPanelProps {
  objects: DetectedImageObject[];
  suggestedTitle: string;
  suggestedDescription: string;
  suggestedCategory: ItemCategory;
  onApplyToForm?: (patch: {
    title?: string;
    description?: string;
    category?: ItemCategory;
  }) => void;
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

export function DetectedObjectsPanel({
  objects,
  suggestedTitle,
  suggestedDescription,
  suggestedCategory,
  onApplyToForm,
}: DetectedObjectsPanelProps) {
  if (objects.length === 0) return null;

  return (
    <section
      aria-label="AI identified objects and verifiable attributes"
      className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[var(--ofi-primary-ink)] shrink-0" aria-hidden="true" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ofi-ink)]">
            Identified objects ({objects.length})
          </h2>
        </div>

        {onApplyToForm && (suggestedTitle || suggestedDescription || suggestedCategory !== "Other") && (
          <button
            type="button"
            onClick={() =>
              onApplyToForm({
                title: suggestedTitle || undefined,
                description: suggestedDescription || undefined,
                category: suggestedCategory !== "Other" ? suggestedCategory : undefined,
              })
            }
            className="ofi-btn-secondary min-h-[36px] px-3 text-xs"
          >
            Fill form from photo analysis
          </button>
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
    </section>
  );
}

"use client";

/**
 * @module components/VisualAttributesEditor
 * Collapsible accessible editor for AI-extracted or manual visual item traits
 * (colors, brand/model, material, and visible distinguishing marks).
 */
import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { FIELD_LIMITS } from "@/config/limits";
import type { ExtractedAttributes } from "@/types";

interface VisualAttributesEditorProps {
  attributes: ExtractedAttributes;
  onAttributesChange: (attrs: ExtractedAttributes) => void;
}

export function VisualAttributesEditor({
  attributes,
  onAttributesChange,
}: VisualAttributesEditorProps) {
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

  function addMark() {
    const clean = newMark.trim();
    if (!clean) return;
    onAttributesChange({
      ...attributes,
      distinguishingMarks: [...attributes.distinguishingMarks, clean].slice(
        0,
        FIELD_LIMITS.maxMarks
      ),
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
    <>
      {detectedChips.length > 0 && (
        <ul
          aria-label="Detected visual attributes"
          className="flex flex-wrap items-center gap-1.5 list-none m-0 p-0"
        >
          <li className="text-[11px] font-medium text-[var(--ofi-stone)] mr-1">
            Visual notes:
          </li>
          {detectedChips.map((chip, idx) => (
            <li
              key={`${chip}-${idx}`}
              className="rounded-[4px] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-2 py-0.5 text-xs font-medium text-[var(--ofi-ink)]"
            >
              {chip}
            </li>
          ))}
        </ul>
      )}

      <details className="rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] px-3.5 py-2.5 text-xs">
        <summary className="cursor-pointer font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] flex items-center justify-between list-none min-h-[36px]">
          <span>Edit AI-detected details (optional)</span>
          <ChevronDown className="h-4 w-4" aria-hidden="true" />
        </summary>

        <div className="pt-3 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="attr-colors"
                className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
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
                    .filter(Boolean)
                    .slice(0, FIELD_LIMITS.maxColors);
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
                className="ofi-input"
              />
            </div>

            <div>
              <label
                htmlFor="attr-brand"
                className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
              >
                Brand / model
              </label>
              <input
                id="attr-brand"
                name="attr-brand"
                type="text"
                maxLength={FIELD_LIMITS.brandOrModel}
                value={attributes.brandOrModel}
                onChange={(e) =>
                  onAttributesChange({
                    ...attributes,
                    brandOrModel: e.target.value,
                  })
                }
                placeholder="e.g., Sony WH-1000XM5"
                className="ofi-input"
              />
            </div>

            <div>
              <label
                htmlFor="attr-material"
                className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
              >
                Material
              </label>
              <input
                id="attr-material"
                name="attr-material"
                type="text"
                maxLength={FIELD_LIMITS.material}
                value={attributes.material}
                onChange={(e) =>
                  onAttributesChange({
                    ...attributes,
                    material: e.target.value,
                  })
                }
                placeholder="e.g., Leather, Canvas"
                className="ofi-input"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="attr-new-mark"
              className="block text-xs font-medium text-[var(--ofi-stone)] mb-1"
            >
              Visible marks or stickers
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {attributes.distinguishingMarks.map((mark, idx) => (
                <span
                  key={`${mark}-${idx}`}
                  className="inline-flex items-center gap-1 rounded-[4px] bg-[var(--ofi-surface)] border border-[var(--ofi-border)] px-2.5 py-1 text-xs font-medium text-[var(--ofi-ink)]"
                >
                  <span>{mark}</span>
                  <button
                    type="button"
                    onClick={() => removeMark(idx)}
                    className="text-[var(--ofi-stone)] hover:text-[var(--ofi-error-ink)] cursor-pointer"
                    aria-label={`Remove ${mark}`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                id="attr-new-mark"
                name="attr-new-mark"
                type="text"
                maxLength={FIELD_LIMITS.markItem}
                value={newMark}
                onChange={(e) => setNewMark(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addMark();
                  }
                }}
                placeholder="Add visible mark (e.g., Scuff on corner)"
                className="ofi-input flex-1"
              />
              <button
                type="button"
                onClick={addMark}
                className="ofi-btn-secondary text-xs px-4"
              >
                Add
              </button>
            </div>
          </div>
        </div>
      </details>
    </>
  );
}

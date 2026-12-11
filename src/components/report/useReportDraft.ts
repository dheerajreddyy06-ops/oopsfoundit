"use client";

import { useCallback, useEffect, useState } from "react";
import { ITEM_CATEGORIES } from "@/config/matching";
import type { ExtractedAttributes, ItemCategory } from "@/types";
import { getLocalDateTimeInputValue } from "@/utils/validation";

/** Creates a blank manual attribute object for report intake forms. */
export function createDefaultAttributes(): ExtractedAttributes {
  return {
    colors: [],
    material: "",
    brandOrModel: "",
    distinguishingMarks: [],
    summary: "",
    extractionMode: "manual",
  };
}

/**
 * Shared client draft hook for Lost & Found intake forms.
 * Persists core text fields safely in localStorage and initializes
 * eventDate in the browser's local timezone after mount to avoid hydration drift.
 */
export function useReportDraft(draftKey: string) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Electronics");
  const [description, setDescription] = useState("");
  const [locationArea, setLocationArea] = useState("");
  const [locationLandmark, setLocationLandmark] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [attributes, setAttributes] = useState<ExtractedAttributes>(
    createDefaultAttributes
  );
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);

  useEffect(() => {
    let restoredDate = "";
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const draft = JSON.parse(raw) as Partial<{
          title: string;
          category: ItemCategory;
          description: string;
          locationArea: string;
          locationLandmark: string;
          eventDate: string;
        }>;
        if (draft.title) setTitle(draft.title);
        if (draft.category && ITEM_CATEGORIES.includes(draft.category)) {
          setCategory(draft.category);
        }
        if (draft.description) setDescription(draft.description);
        if (draft.locationArea) setLocationArea(draft.locationArea);
        if (draft.locationLandmark) setLocationLandmark(draft.locationLandmark);
        if (
          typeof draft.eventDate === "string" &&
          draft.eventDate.trim() &&
          !Number.isNaN(new Date(draft.eventDate).getTime())
        ) {
          restoredDate = draft.eventDate;
        }
        if (draft.title || draft.description || draft.locationArea) {
          setDraftRestored(true);
        }
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setEventDate(restoredDate || getLocalDateTimeInputValue());
      setDraftLoaded(true);
    }
  }, [draftKey]);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      if (!title && !description && !locationArea && !locationLandmark) {
        localStorage.removeItem(draftKey);
        return;
      }
      localStorage.setItem(
        draftKey,
        JSON.stringify({
          title,
          category,
          description,
          locationArea,
          locationLandmark,
          eventDate,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    category,
    description,
    draftKey,
    draftLoaded,
    eventDate,
    locationArea,
    locationLandmark,
    title,
  ]);

  const removeStoredDraft = useCallback(() => {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      // Ignore storage access errors
    }
  }, [draftKey]);

  const clearDraft = useCallback(
    (onExtraReset?: () => void) => {
      removeStoredDraft();
      setTitle("");
      setCategory("Electronics");
      setDescription("");
      setLocationArea("");
      setLocationLandmark("");
      setEventDate(getLocalDateTimeInputValue());
      setImageUrl(null);
      setAttributes(createDefaultAttributes());
      setDraftRestored(false);
      onExtraReset?.();
    },
    [removeStoredDraft]
  );

  const applyImageSuggestions = useCallback(
    (
      patch: { title?: string; description?: string; category?: ItemCategory },
      forceOverwrite = false
    ) => {
      if (patch.category) setCategory(patch.category);
      if (patch.title) {
        setTitle((prev) => (forceOverwrite || !prev.trim() ? patch.title! : prev));
      }
      if (patch.description) {
        setDescription((prev) =>
          forceOverwrite || !prev.trim() ? patch.description! : prev
        );
      }
    },
    []
  );

  return {
    title,
    setTitle,
    category,
    setCategory,
    description,
    setDescription,
    locationArea,
    setLocationArea,
    locationLandmark,
    setLocationLandmark,
    eventDate,
    setEventDate,
    imageUrl,
    setImageUrl,
    attributes,
    setAttributes,
    draftRestored,
    applyImageSuggestions,
    clearDraft,
    removeStoredDraft,
  };
}

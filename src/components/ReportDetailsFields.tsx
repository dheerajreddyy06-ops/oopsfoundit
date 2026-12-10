"use client";

/**
 * @module components/ReportDetailsFields
 * Shared accessible core report inputs (title, category, location, landmark,
 * event timestamp, and description) reused across Lost and Found reporting flows.
 */
import React from "react";
import { FIELD_LIMITS } from "@/config/limits";
import { ITEM_CATEGORIES } from "@/config/matching";
import type { ItemCategory } from "@/types";

export interface ReportDetailsFieldsProps {
  prefix: "lost" | "found";
  title: string;
  onTitleChange: (val: string) => void;
  titlePlaceholder: string;
  category: ItemCategory;
  onCategoryChange: (cat: ItemCategory) => void;
  locationArea: string;
  onLocationAreaChange: (val: string) => void;
  locationAreaLabel: string;
  locationLandmark: string;
  onLocationLandmarkChange: (val: string) => void;
  locationLandmarkPlaceholder: string;
  eventDate: string;
  onEventDateChange: (val: string) => void;
  eventDateLabel: string;
  description: string;
  onDescriptionChange: (val: string) => void;
  descriptionPlaceholder: string;
}

export function ReportDetailsFields({
  prefix,
  title,
  onTitleChange,
  titlePlaceholder,
  category,
  onCategoryChange,
  locationArea,
  onLocationAreaChange,
  locationAreaLabel,
  locationLandmark,
  onLocationLandmarkChange,
  locationLandmarkPlaceholder,
  eventDate,
  onEventDateChange,
  eventDateLabel,
  description,
  onDescriptionChange,
  descriptionPlaceholder,
}: ReportDetailsFieldsProps) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${prefix}-title`}
            className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
          >
            Item name *
          </label>
          <input
            id={`${prefix}-title`}
            name={`${prefix}-title`}
            type="text"
            required
            maxLength={FIELD_LIMITS.title}
            value={title}
            onChange={(e) => onTitleChange(e.target.value)}
            placeholder={titlePlaceholder}
            className="ofi-input"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-category`}
            className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
          >
            Category *
          </label>
          <select
            id={`${prefix}-category`}
            name={`${prefix}-category`}
            value={category}
            onChange={(e) => onCategoryChange(e.target.value as ItemCategory)}
            className="ofi-input"
          >
            {ITEM_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${prefix}-location-area`}
            className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
          >
            {locationAreaLabel} *
          </label>
          <input
            id={`${prefix}-location-area`}
            name={`${prefix}-location-area`}
            type="text"
            required
            maxLength={FIELD_LIMITS.locationArea}
            value={locationArea}
            onChange={(e) => onLocationAreaChange(e.target.value)}
            placeholder="e.g., Central Station"
            className="ofi-input"
          />
        </div>

        <div>
          <label
            htmlFor={`${prefix}-location-landmark`}
            className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
          >
            Specific spot / landmark (optional)
          </label>
          <input
            id={`${prefix}-location-landmark`}
            name={`${prefix}-location-landmark`}
            type="text"
            maxLength={FIELD_LIMITS.locationLandmark}
            value={locationLandmark}
            onChange={(e) => onLocationLandmarkChange(e.target.value)}
            placeholder={locationLandmarkPlaceholder}
            className="ofi-input"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`${prefix}-event-date`}
          className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
        >
          {eventDateLabel} *
        </label>
        <input
          id={`${prefix}-event-date`}
          name={`${prefix}-event-date`}
          type="datetime-local"
          required
          value={eventDate}
          onChange={(e) => onEventDateChange(e.target.value)}
          className="ofi-input sm:w-1/2 tabular-nums"
        />
      </div>

      <div>
        <label
          htmlFor={`${prefix}-description`}
          className="block text-[13px] font-medium text-[var(--ofi-ink)] mb-1.5"
        >
          Distinctive details *
        </label>
        <textarea
          id={`${prefix}-description`}
          name={`${prefix}-description`}
          required
          rows={3}
          maxLength={FIELD_LIMITS.description}
          value={description}
          onChange={(e) => onDescriptionChange(e.target.value)}
          placeholder={descriptionPlaceholder}
          className="ofi-input min-h-[88px] py-2.5"
        />
      </div>
    </>
  );
}

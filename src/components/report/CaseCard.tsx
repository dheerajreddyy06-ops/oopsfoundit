"use client";

/**
 * @module components/CaseCard
 * Theme-aware editorial card displaying a Lost or Found report summary,
 * extracted attributes, location, date, and optional contextual action slot.
 */
import React from "react";
import { Calendar, CheckCircle2, Clock, Lock, MapPin, Tag } from "lucide-react";
import type { ItemReport } from "@/types";
import { formatListingTimestamp } from "@/utils/validation";

interface CaseCardProps {
  report: ItemReport;
  actionSlot?: React.ReactNode;
}

export const CaseCard = React.memo(function CaseCard({
  report,
  actionSlot,
}: CaseCardProps) {
  const isLost = report.type === "lost";
  const listedIso = report.createdAt || report.eventDate;
  const formattedListedAt = formatListingTimestamp(report.createdAt, report.eventDate);
  const formattedEventDate = (() => {
    try {
      return new Date(report.eventDate).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
    } catch {
      return report.eventDate;
    }
  })();

  const statusBadge =
    report.status === "recovered"
      ? {
          label: "Returned",
          cls: "bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)]",
          icon: CheckCircle2,
        }
      : report.status === "matched"
        ? {
            label: "Potential match",
            cls: "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]",
            icon: null,
          }
        : {
            label: "Active",
            cls: "bg-[var(--ofi-oat)] text-[var(--ofi-stone)]",
            icon: null,
          };

  const StatusIcon = statusBadge.icon;

  const chips = [
    ...report.extractedAttributes.colors,
    report.extractedAttributes.brandOrModel,
    ...report.extractedAttributes.distinguishingMarks,
  ]
    .filter((v) => v && v.toLowerCase() !== "unknown")
    .slice(0, 4);

  return (
    <article className="h-full ofi-card overflow-hidden transition-colors hover:border-[var(--ofi-outline)] flex flex-col">
      <div className="relative h-44 bg-[var(--ofi-oat-low)] border-b border-[var(--ofi-border)] flex items-center justify-center overflow-hidden">
        {report.imageUrl ? (
          <img
            src={report.imageUrl}
            alt={report.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="text-center px-4 text-[var(--ofi-stone)]">
            <Tag className="h-6 w-6 mx-auto mb-1 opacity-70" aria-hidden="true" />
            <span className="text-[11px] font-mono uppercase tracking-wider">
              No photo provided
            </span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-medium ${
              isLost
                ? "bg-[var(--ofi-error-container)] text-[var(--ofi-error-ink)]"
                : "bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)]"
            }`}
          >
            {isLost ? "Lost" : "Found"}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium ${statusBadge.cls}`}
          >
            {StatusIcon && <StatusIcon className="h-3 w-3" aria-hidden="true" />}
            <span>{statusBadge.label}</span>
          </span>
        </div>

        <span className="absolute top-3 right-3 rounded-[4px] bg-[var(--ofi-surface)]/95 border border-[var(--ofi-border)] px-2 py-0.5 text-[11px] font-mono text-[var(--ofi-stone)] tabular-nums">
          {report.caseNumber || `REF-${report.id.slice(0, 4).toUpperCase()}`}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
            {report.category}
          </span>
          <h3 className="font-serif text-xl font-medium text-[var(--ofi-ink)] leading-snug mt-0.5">
            {report.title}
          </h3>
          <p className="text-sm text-[var(--ofi-stone)] line-clamp-2 mt-1 leading-relaxed">
            {report.description}
          </p>
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip, idx) => (
              <span
                key={`${chip}-${idx}`}
                className="rounded-[4px] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-2 py-0.5 text-xs font-medium text-[var(--ofi-ink)]"
              >
                {chip}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-3 border-t border-[var(--ofi-border)] space-y-1.5 text-xs text-[var(--ofi-stone)]">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[var(--ofi-stone)] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {report.locationArea}
              {report.locationLandmark ? ` · ${report.locationLandmark}` : ""}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 tabular-nums font-medium text-[var(--ofi-ink)]">
              <Clock className="h-3.5 w-3.5 text-[var(--ofi-primary-ink)] shrink-0" aria-hidden="true" />
              <time dateTime={listedIso}>Listed {formattedListedAt}</time>
            </span>
            {report.type === "found" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--ofi-success-ink)]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Clues sealed</span>
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--ofi-stone)] tabular-nums">
            <Calendar className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {isLost ? "Lost" : "Found"}:{" "}
              <time dateTime={report.eventDate}>{formattedEventDate}</time>
            </span>
          </div>
        </div>

        {actionSlot && <div className="pt-2">{actionSlot}</div>}
      </div>
    </article>
  );
});

"use client";

import React from "react";
import { Calendar, CheckCircle2, Lock, MapPin, Tag } from "lucide-react";
import type { ItemReport } from "@/types";

interface CaseCardProps {
  report: ItemReport;
  actionSlot?: React.ReactNode;
}

export const CaseCard = React.memo(function CaseCard({
  report,
  actionSlot,
}: CaseCardProps) {
  const isLost = report.type === "lost";
  const formattedDate = (() => {
    try {
      return new Date(report.eventDate).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return report.eventDate;
    }
  })();

  const statusBadge =
    report.status === "recovered"
      ? {
          label: "Returned",
          cls: "bg-[#E6F0EA] text-[#1B4332]",
          icon: CheckCircle2,
        }
      : report.status === "matched"
        ? {
            label: "Potential match",
            cls: "bg-[#FDF3D7] text-[#6B4700]",
            icon: null,
          }
        : {
            label: "Active",
            cls: "bg-[#EDE7DC] text-[#5C5850]",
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
    <article className="h-full rounded-[10px] border border-[#E4DFD3] bg-white overflow-hidden transition-colors hover:border-[#78736A]/50 flex flex-col">
      <div className="relative h-44 bg-[#F5F1E8] border-b border-[#E4DFD3] flex items-center justify-center overflow-hidden">
        {report.imageUrl ? (
          <img
            src={report.imageUrl}
            alt={report.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="text-center px-4 text-[#5C5850]">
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
                ? "bg-[#FAE8E4] text-[#7A281C]"
                : "bg-[#E6EFEA] text-[#1E332A]"
            }`}
          >
            {isLost ? "Lost" : "Found"}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium ${statusBadge.cls}`}
          >
            {StatusIcon && <StatusIcon className="h-3 w-3" />}
            <span>{statusBadge.label}</span>
          </span>
        </div>

        <span className="absolute top-3 right-3 rounded-[4px] bg-white/95 border border-[#E4DFD3] px-2 py-0.5 text-[11px] font-mono text-[#5C5850] tabular-nums">
          {report.caseNumber || `REF-${report.id.slice(0, 4).toUpperCase()}`}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        <div>
          <span className="text-[11px] font-medium uppercase tracking-wider text-[#7D3926]">
            {report.category}
          </span>
          <h3 className="font-serif text-xl font-medium text-[#1F1E1B] leading-snug mt-0.5">
            {report.title}
          </h3>
          <p className="text-sm text-[#5C5850] line-clamp-2 mt-1 leading-relaxed">
            {report.description}
          </p>
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip, idx) => (
              <span
                key={`${chip}-${idx}`}
                className="rounded-[4px] bg-[#F5F1E8] border border-[#E4DFD3] px-2 py-0.5 text-xs font-medium text-[#1F1E1B]"
              >
                {chip}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-3 border-t border-[#E4DFD3] space-y-1.5 text-xs text-[#5C5850]">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#5C5850] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {report.locationArea}
              {report.locationLandmark ? ` · ${report.locationLandmark}` : ""}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="h-3.5 w-3.5 text-[#5C5850] shrink-0" aria-hidden="true" />
              <time dateTime={report.eventDate}>{formattedDate}</time>
            </span>
            {report.type === "found" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#2D6A4F]">
                <Lock className="h-3 w-3" aria-hidden="true" />
                <span>Clues sealed</span>
              </span>
            )}
          </div>
        </div>

        {actionSlot && <div className="pt-2">{actionSlot}</div>}
      </div>
    </article>
  );
});

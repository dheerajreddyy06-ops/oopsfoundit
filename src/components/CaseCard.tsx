"use client";

import React from "react";
import { Calendar, Lock, MapPin, Tag } from "lucide-react";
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
      ? { label: "Recovered", cls: "bg-[#ECFDF5] text-[#059669] border-[#059669]/25" }
      : report.status === "matched"
        ? { label: "Match Found", cls: "bg-[#FEF3C7] text-[#B45309] border-[#D97706]/30" }
        : { label: "Active", cls: "bg-[#F3EFE6] text-[#475569] border-[#E7E2D8]" };

  const chips = [
    ...report.extractedAttributes.colors,
    report.extractedAttributes.brandOrModel,
    ...report.extractedAttributes.distinguishingMarks,
  ]
    .filter((v) => v && v.toLowerCase() !== "unknown")
    .slice(0, 4);

  return (
    <article className="rounded-xl border border-[#E7E2D8] bg-white overflow-hidden shadow-xs hover:shadow-md transition-shadow flex flex-col">
      <div className="relative h-44 bg-[#F3EFE6] border-b border-[#E7E2D8] flex items-center justify-center overflow-hidden">
        {report.imageUrl ? (
          <img
            src={report.imageUrl}
            alt={report.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="text-center px-4 text-[#475569]">
            <Tag className="h-7 w-7 mx-auto mb-1 opacity-60" />
            <span className="text-xs font-mono uppercase tracking-wider">
              No Photo Provided
            </span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex items-center gap-1.5">
          <span
            className={`px-2.5 py-1 rounded-md text-xs font-mono font-semibold uppercase tracking-wider shadow-xs ${
              isLost
                ? "bg-[#D97706] text-white"
                : "bg-[#0F172A] text-white"
            }`}
          >
            {isLost ? "LOST" : "FOUND"}
          </span>
          <span
            className={`px-2 py-1 rounded-md text-[11px] font-medium border ${statusBadge.cls}`}
          >
            {statusBadge.label}
          </span>
        </div>

        <span className="absolute top-3 right-3 rounded-md bg-white/95 backdrop-blur-xs border border-[#E7E2D8] px-2 py-1 text-[11px] font-mono text-[#0F172A]">
          {report.caseNumber || `CASE-${report.id.slice(0, 6).toUpperCase()}`}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#B45309]">
            {report.category}
          </span>
          <h3 className="font-serif text-lg font-semibold text-[#0F172A] leading-snug mt-0.5">
            {report.title}
          </h3>
          <p className="text-sm text-[#475569] line-clamp-2 mt-1">
            {report.description}
          </p>
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip, idx) => (
              <span
                key={`${chip}-${idx}`}
                className="rounded-md bg-[#FAF8F5] border border-[#E7E2D8] px-2 py-0.5 text-[11px] font-medium text-[#0F172A]"
              >
                {chip}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-3 border-t border-[#E7E2D8] space-y-1.5 text-xs text-[#475569]">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#D97706] shrink-0" />
            <span className="truncate">
              {report.locationArea}
              {report.locationLandmark ? ` — ${report.locationLandmark}` : ""}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>{formattedDate}</span>
            </span>
            {report.type === "found" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#059669]">
                <Lock className="h-3 w-3" />
                <span>Private Clues Sealed</span>
              </span>
            )}
          </div>
        </div>

        {actionSlot && <div className="pt-2">{actionSlot}</div>}
      </div>
    </article>
  );
});

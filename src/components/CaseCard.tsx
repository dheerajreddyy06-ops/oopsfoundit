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
          cls: "border border-emerald-400/30 bg-emerald-500/15 text-emerald-300",
          icon: CheckCircle2,
        }
      : report.status === "matched"
        ? {
            label: "Potential match",
            cls: "border border-amber-400/30 bg-amber-500/15 text-amber-200",
            icon: null,
          }
        : {
            label: "Active",
            cls: "border border-white/15 bg-white/10 text-[#D4D4DC]",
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
    <article className="glass-panel h-full rounded-[14px] overflow-hidden transition-colors hover:border-white/30 flex flex-col">
      <div className="relative h-44 bg-[#0D0D11] border-b border-white/10 flex items-center justify-center overflow-hidden">
        {report.imageUrl ? (
          <img
            src={report.imageUrl}
            alt={report.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="text-center px-4 text-[#B8B8BE]">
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
                ? "border border-rose-400/30 bg-rose-500/15 text-rose-200"
                : "border border-emerald-400/30 bg-emerald-500/15 text-emerald-300"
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

        <span className="absolute top-3 right-3 rounded-[4px] bg-[#0D0D11]/90 border border-white/15 px-2 py-0.5 text-[11px] font-mono text-[#D4D4DC] tabular-nums">
          {report.caseNumber || `REF-${report.id.slice(0, 4).toUpperCase()}`}
        </span>
      </div>

      <div className="p-4 flex-1 flex flex-col gap-3">
        <div>
          <span className="text-[11px] font-mono font-medium uppercase tracking-wider text-[#C9BEFF]">
            {report.category}
          </span>
          <h3 className="text-lg font-semibold text-[#F2F2F5] leading-snug mt-0.5 tracking-tight">
            {report.title}
          </h3>
          <p className="text-sm text-[#B8B8BE] line-clamp-2 mt-1 leading-relaxed">
            {report.description}
          </p>
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {chips.map((chip, idx) => (
              <span
                key={`${chip}-${idx}`}
                className="rounded-[4px] bg-white/5 border border-white/15 px-2 py-0.5 text-xs font-medium text-[#ECECF0]"
              >
                {chip}
              </span>
            ))}
          </div>
        )}

        <div className="mt-auto pt-3 border-t border-white/10 space-y-1.5 text-xs text-[#B8B8BE]">
          <div className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-[#B8B8BE] shrink-0" aria-hidden="true" />
            <span className="truncate">
              {report.locationArea}
              {report.locationLandmark ? ` · ${report.locationLandmark}` : ""}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="h-3.5 w-3.5 text-[#B8B8BE] shrink-0" aria-hidden="true" />
              <time dateTime={report.eventDate}>{formattedDate}</time>
            </span>
            {report.type === "found" && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#36D67E]">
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

"use client";

/**
 * @module components/dashboard/MatchListCard
 * Renders an interactive match row in Dashboard with caller-role status badge,
 * ConfidenceMeter breakdown, and action link to the match resolution workflow.
 */
import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, Tag } from "lucide-react";
import { ConfidenceMeter } from "@/components/report/ConfidenceMeter";
import type { ItemReport, MatchRecord } from "@/types";

export function getMatchStatusPresentation(match: MatchRecord, isFinder: boolean) {
  if (match.status === "recovered") {
    return {
      label: "Returned",
      cls: "bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)]",
      icon: CheckCircle2,
      cta: "View summary",
    };
  }
  if (match.status === "verified") {
    return {
      label: "Verified match",
      cls: "bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)]",
      icon: CheckCircle2,
      cta: "Coordinate pickup",
    };
  }
  if (match.status === "verification_submitted") {
    return isFinder
      ? {
          label: "Review answers",
          cls: "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]",
          icon: Clock,
          cta: "Review & confirm",
        }
      : {
          label: "Waiting for finder",
          cls: "bg-[var(--ofi-oat)] text-[var(--ofi-stone)]",
          icon: Clock,
          cta: "Inspect status",
        };
  }
  if (match.status === "rejected") {
    return isFinder
      ? {
          label: "Declined",
          cls: "bg-[var(--ofi-error-container)] text-[var(--ofi-error-ink)]",
          icon: null,
          cta: "Inspect details",
        }
      : {
          label: "Try again",
          cls: "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]",
          icon: Clock,
          cta: "Answer prompt",
        };
  }
  return isFinder
    ? {
        label: "Awaiting owner",
        cls: "bg-[var(--ofi-oat)] text-[var(--ofi-stone)]",
        icon: Clock,
        cta: "Inspect match",
      }
    : {
        label: "Potential match",
        cls: "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]",
        icon: Clock,
        cta: "Verify ownership",
      };
}

interface MatchListCardProps {
  match: MatchRecord;
  lostReport?: ItemReport;
  foundReport?: ItemReport;
  isFinder: boolean;
}

export function MatchListCard({
  match,
  lostReport,
  foundReport,
  isFinder,
}: MatchListCardProps) {
  const statusInfo = getMatchStatusPresentation(match, isFinder);
  const StatusIcon = statusInfo.icon;
  const pct = Math.round(match.confidenceScore * 100);
  const thumbUrl = foundReport?.imageUrl || lostReport?.imageUrl || null;
  const title = foundReport?.title || lostReport?.title || "Matched item";

  return (
    <article className="ofi-card p-5 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
        <div className="md:col-span-4">
          {thumbUrl ? (
            <img
              src={thumbUrl}
              alt={title}
              loading="lazy"
              decoding="async"
              className="w-full h-36 object-cover rounded-[6px] border border-[var(--ofi-border)]"
            />
          ) : (
            <div className="w-full h-36 rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] flex flex-col items-center justify-center text-[var(--ofi-stone)] gap-1">
              <Tag className="h-5 w-5 opacity-70" aria-hidden="true" />
              <span className="text-[11px] font-mono">{match.casePairCode}</span>
            </div>
          )}
        </div>

        <div className="md:col-span-5 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${statusInfo.cls}`}
            >
              {StatusIcon && <StatusIcon className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{statusInfo.label}</span>
            </span>
            <span className="font-mono text-xs text-[var(--ofi-stone)] tabular-nums">
              {pct}% · {match.casePairCode}
            </span>
          </div>

          <h3 className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
            {title}
          </h3>
          <p className="text-xs text-[var(--ofi-stone)]">
            {isFinder ? "You logged the found item" : "You are claiming this item"} ·{" "}
            {foundReport?.locationArea || lostReport?.locationArea || ""}
          </p>
        </div>

        <div className="md:col-span-3 flex md:justify-end">
          <Link
            href={`/matches/${match.id}`}
            className="w-full md:w-auto ofi-btn-primary text-xs px-4"
          >
            <span>{statusInfo.cta}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>

      <ConfidenceMeter
        confidenceScore={match.confidenceScore}
        subScores={match.subScores}
        matchingMode={match.matchingMode}
        explanation={match.explanation}
      />
    </article>
  );
}

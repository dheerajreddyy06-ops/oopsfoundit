"use client";

/**
 * @module components/chat/ChatMessageCards
 * Focused presentational sub-cards rendered inside Detective Chatbot messages:
 * AI photo summary readout, private verification status card, and matched listings.
 */
import React from "react";
import Link from "next/link";
import {
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
} from "lucide-react";
import type {
  ChatExtractedDraft,
  ChatImageAnalysis,
} from "@/components/chat/chat-helpers";
import type { ItemReport, MatchRecord } from "@/types";
import { formatListingTimestamp } from "@/utils/validation";

export function ChatImageAnalysisCard({ analysis }: { analysis: ChatImageAnalysis }) {
  const hasIdentifiedContent = Boolean(
    analysis.suggestedTitle ||
      analysis.attributes?.summary ||
      analysis.attributes?.colors?.length
  );

  return (
    <div className="mt-2.5 rounded-lg border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-2.5 text-xs space-y-1">
      <div className="flex items-center gap-1.5 font-medium text-[var(--ofi-secondary-ink)]">
        <Camera className="h-3.5 w-3.5" aria-hidden="true" />
        <span>What this image contains</span>
      </div>
      {hasIdentifiedContent ? (
        <div className="space-y-0.5 text-[var(--ofi-ink)]">
          <p className="font-medium">
            {analysis.suggestedTitle || analysis.suggestedCategory}
            {analysis.attributes?.brandOrModel
              ? ` · ${analysis.attributes.brandOrModel}`
              : ""}
          </p>
          {analysis.attributes?.colors?.length > 0 && (
            <p className="text-[var(--ofi-stone)]">
              Colors: {analysis.attributes.colors.join(", ")}
            </p>
          )}
          {analysis.attributes?.summary && (
            <p className="text-[var(--ofi-stone)]">{analysis.attributes.summary}</p>
          )}
        </div>
      ) : (
        <p className="text-[var(--ofi-stone)]">
          {analysis.fallbackReason ||
            "Photo received. Describe what the image shows below."}
        </p>
      )}
    </div>
  );
}

interface ChatVerificationCardProps {
  match: MatchRecord;
  statusNote?: string;
  currentUid?: string;
  busy: boolean;
  onMarkReturned: (match: MatchRecord) => void;
  onConfirmOwnership: (match: MatchRecord) => void;
  onCheckStatus: (matchId: string) => void;
}

export function ChatVerificationCard({
  match,
  statusNote,
  currentUid,
  busy,
  onMarkReturned,
  onConfirmOwnership,
  onCheckStatus,
}: ChatVerificationCardProps) {
  return (
    <div className="mt-2.5 rounded-lg border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-2.5 text-xs space-y-2">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 font-medium text-[var(--ofi-primary-ink)]">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Claim {match.casePairCode}</span>
        </span>
        <span className="font-mono text-[11px] text-[var(--ofi-stone)]">
          Status: {match.status.replace(/_/g, " ")}
        </span>
      </div>

      {statusNote && <p className="text-[var(--ofi-ink)]">{statusNote}</p>}

      {match.unlockedHandoffInstructions && (
        <div className="rounded-md border border-[var(--ofi-success-ink)]/30 bg-[var(--ofi-success-container)] p-2 text-[var(--ofi-success-ink)] space-y-1">
          <p className="font-medium">Unlocked Pickup Instructions</p>
          <p className="text-[var(--ofi-ink)]">{match.unlockedHandoffInstructions}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {match.status === "verified" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onMarkReturned(match)}
            className="ofi-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
          >
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            <span>Mark Item Returned</span>
          </button>
        ) : match.status === "verification_submitted" &&
          currentUid === match.foundOwnerId ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onConfirmOwnership(match)}
            className="ofi-btn-primary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
          >
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            <span>Confirm &amp; Unlock Pickup</span>
          </button>
        ) : match.status !== "recovered" ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onCheckStatus(match.id)}
            className="ofi-btn-secondary px-2.5 py-1 text-[11px] inline-flex items-center gap-1"
          >
            <RefreshCw
              className={`h-3 w-3 ${busy ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Check Pickup Status</span>
          </button>
        ) : null}

        <Link
          href={`/matches/${match.id}`}
          className="text-[11px] font-medium text-[var(--ofi-secondary-ink)] hover:underline"
        >
          Open Match Page
        </Link>
      </div>
    </div>
  );
}

interface ChatMatchedListingsCardProps {
  reports: ItemReport[];
  extracted?: ChatExtractedDraft;
  userSourceText?: string;
  onStartRecovery: (
    item: ItemReport,
    contextNote: string,
    locationHint: string
  ) => void;
}

export function ChatMatchedListingsCard({
  reports,
  extracted,
  userSourceText,
  onStartRecovery,
}: ChatMatchedListingsCardProps) {
  return (
    <div className="mt-2.5 space-y-1.5">
      <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)] flex items-center gap-1">
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        <span>Matching community listings</span>
      </p>
      {reports.map((item) => (
        <div
          key={item.id}
          className="rounded-lg border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-2 text-xs flex items-center justify-between gap-2.5 flex-wrap"
        >
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {item.imageUrl ? (
              <img
                src={item.imageUrl}
                alt={item.title}
                className="h-11 w-11 rounded-[6px] object-cover border border-[var(--ofi-border)] shrink-0 bg-[var(--ofi-surface)]"
              />
            ) : (
              <span className="h-11 w-11 rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] flex items-center justify-center text-[var(--ofi-stone)] shrink-0">
                <Tag className="h-4 w-4 opacity-70" aria-hidden="true" />
              </span>
            )}
            <div className="min-w-0 space-y-0.5 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)]">
                  {item.type}
                </span>
                {item.status === "recovered" && (
                  <span className="rounded px-1.5 py-0.5 text-[10px] font-medium bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)]">
                    Returned
                  </span>
                )}
                <span className="font-medium text-[var(--ofi-ink)] truncate">
                  {item.title}
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-[var(--ofi-stone)] flex-wrap">
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  {item.locationArea}
                </span>
                <span className="inline-flex items-center gap-0.5">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  Listed {formatListingTimestamp(item.createdAt, item.eventDate)}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {item.type === "found" && item.status !== "recovered" && (
              <button
                type="button"
                onClick={() =>
                  onStartRecovery(
                    item,
                    extracted?.description || userSourceText || "",
                    extracted?.locationArea || ""
                  )
                }
                className="ofi-btn-primary px-2.5 py-1 text-[11px] whitespace-nowrap"
              >
                Recover in chat
              </button>
            )}
            <Link
              href={`/explore?type=${item.type}&q=${encodeURIComponent(item.title)}`}
              className="rounded-[4px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ofi-ink)] hover:bg-[var(--ofi-oat-low)] transition-colors"
            >
              View
            </Link>
          </div>
        </div>
      ))}
    </div>
  );
}

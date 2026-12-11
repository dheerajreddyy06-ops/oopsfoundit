"use client";

/**
 * @module app/page
 * Full-screen editorial overview introducing Oops! Found It, core workflow steps,
 * recent showcase preview, and latest public community items.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, LayoutGrid, Table2 } from "lucide-react";
import { LostAndFoundChatbot } from "@/components/chat/LostAndFoundChatbot";
import { useTheme } from "@/components/layout/ThemeProvider";
import { CaseCard } from "@/components/report/CaseCard";
import { RecentReportsTable } from "@/components/report/RecentReportsTable";
import { RectangleButtons } from "@/components/ui/rectangle-buttons";
import { PAGINATION } from "@/config/limits";
import { listPublicReports } from "@/services/data-client";
import type { ItemReport } from "@/types";
import {
  compareReportsByLatestListing,
  isDirectResponseReport,
} from "@/utils/validation";

export default function LandingPage() {
  const { theme } = useTheme();
  const [recentReports, setRecentReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState<"table" | "cards">("table");

  useEffect(() => {
    let active = true;
    listPublicReports(PAGINATION.explorePageSize)
      .then((items) => {
        if (active) setRecentReports(items);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const sortedRecent = [...recentReports]
    .filter((r) => r.status !== "recovered" && !isDirectResponseReport(r))
    .sort(compareReportsByLatestListing);
  const visibleCards = sortedRecent.slice(0, PAGINATION.recentPreviewCount);
  const visibleTable = sortedRecent.slice(0, PAGINATION.recentPreviewCount * 2);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-10">
      {/* Editorial Hero */}
      <section
        aria-labelledby="hero-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
      >
        <div className="lg:col-span-6 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
              Oops! Found It · AI-assisted lost &amp; found
            </span>
            <h1
              id="hero-heading"
              className="font-serif text-[32px] sm:text-[40px] lg:text-[44px] font-medium tracking-tight text-[var(--ofi-ink)] leading-[1.12] text-balance"
            >
              Lost things, quietly found.
            </h1>
            <p className="text-base text-[var(--ofi-stone)] leading-relaxed max-w-prose">
              Losing something personal is stressful enough. Oops! Found It
              privately compares your description with items turned in across
              your community, verifies ownership without exposing private clues,
              and arranges a safe handover.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <RectangleButtons
              variant="dot-border-button"
              mode={theme === "dark" ? "dark" : "light"}
              hue={0}
              saturation={1.0}
              brightness={1.0}
              href="/report/lost"
              label="Report lost item"
            />
            <RectangleButtons
              variant="dot-border-button"
              mode={theme === "dark" ? "dark" : "light"}
              hue={0}
              saturation={1.0}
              brightness={1.0}
              href="/report/found"
              label="Report found item"
            />
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 min-h-[44px] px-2 text-sm font-medium text-[var(--ofi-secondary-ink)] hover:underline"
            >
              <span>Browse items</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/tutorial"
              className="inline-flex items-center gap-1 min-h-[44px] px-2 text-sm font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] hover:underline"
            >
              <span>How it works (Tutorial)</span>
            </Link>
          </div>

          {/* Editorial Three-Step Summary */}
          <ol
            aria-label="How Oops Found It works"
            className="pt-6 mt-2 border-t border-[var(--ofi-border)] grid grid-cols-1 sm:grid-cols-3 gap-6 list-none m-0 p-0"
          >
            <li className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[var(--ofi-ink)]">
                Describe privately
              </span>
              <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
                Share a photo or brief note — secret verification clues stay
                hidden.
              </p>
            </li>
            <li className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[var(--ofi-ink)]">
                Quiet matching
              </span>
              <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
                Gemini compares visual traits, descriptions, place, and timing.
              </p>
            </li>
            <li className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[var(--ofi-ink)]">
                Verified handover
              </span>
              <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
                Answer the finder&apos;s security check and unlock pickup
                instructions.
              </p>
            </li>
          </ol>
        </div>

        {/* Interactive Detective Chatbot */}
        <div className="lg:col-span-6">
          <LostAndFoundChatbot
            reports={recentReports}
            onReportCreated={(created) =>
              setRecentReports((prev) =>
                [created, ...prev.filter((r) => r.id !== created.id)]
              )
            }
            onReportUpdated={(reportId, imageUrl, extractedAttributes) =>
              setRecentReports((prev) =>
                prev.map((r) =>
                  r.id === reportId
                    ? {
                        ...r,
                        imageUrl,
                        ...(extractedAttributes ? { extractedAttributes } : {}),
                        updatedAt: new Date().toISOString(),
                      }
                    : r
                )
              )
            }
            onReportsRemoved={(ids) =>
              setRecentReports((prev) => prev.filter((r) => !ids.includes(r.id)))
            }
          />
        </div>
      </section>

      {/* Recently Logged Items */}
      <section
        aria-labelledby="recent-items-heading"
        className="space-y-5 pt-2 border-t border-[var(--ofi-border)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2
              id="recent-items-heading"
              className="font-serif text-2xl font-medium text-[var(--ofi-ink)]"
            >
              Recently logged items
            </h2>
            <p className="text-sm text-[var(--ofi-stone)]">
              Spot your belonging? Start a private verification check directly.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Recent items layout"
              className="inline-flex rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-1"
            >
              <button
                type="button"
                aria-pressed={viewMode === "table"}
                onClick={() => setViewMode("table")}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "table"
                    ? "bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)]"
                    : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
                }`}
              >
                <Table2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Table</span>
              </button>
              <button
                type="button"
                aria-pressed={viewMode === "cards"}
                onClick={() => setViewMode("cards")}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === "cards"
                    ? "bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)]"
                    : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Cards</span>
              </button>
            </div>
            <Link href="/explore" className="ofi-btn-secondary">
              <span>View all items</span>
              <ArrowRight className="h-4 w-4 text-[var(--ofi-stone)]" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {loading ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="Loading recent items"
            className="grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-80 ofi-card animate-pulse"
              />
            ))}
          </div>
        ) : sortedRecent.length === 0 ? (
          <div className="ofi-card p-10 text-center space-y-3">
            <p className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
              No items logged yet.
            </p>
            <p className="text-sm text-[var(--ofi-stone)] max-w-md mx-auto">
              Log a lost or found item in 30 seconds, or open Demo mode to try
              matching immediately.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link href="/report/lost" className="ofi-btn-primary">
                Report lost item
              </Link>
              <Link href="/auth" className="ofi-btn-secondary bg-[var(--ofi-oat-low)]">
                Try demo workspace
              </Link>
            </div>
          </div>
        ) : viewMode === "table" ? (
          <RecentReportsTable reports={visibleTable} />
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-5 list-none m-0 p-0">
            {visibleCards.map((report) => (
              <li key={report.id} className="min-w-0">
                <CaseCard
                  report={report}
                  actionSlot={
                    report.status !== "recovered" ? (
                      <Link
                        href={
                          report.type === "found"
                            ? `/explore?claim=${encodeURIComponent(report.id)}`
                            : `/explore?found=${encodeURIComponent(report.id)}`
                        }
                        className="w-full ofi-btn-secondary text-xs"
                      >
                        {report.type === "found" ? "This is mine" : "I found this"}
                      </Link>
                    ) : undefined
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

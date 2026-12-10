"use client";

/**
 * @module app/page
 * Full-screen editorial overview introducing Oops! Found It, core workflow steps,
 * recent showcase preview, and latest public community items.
 */
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Camera, Upload } from "lucide-react";
import { CaseCard } from "@/components/report/CaseCard";
import { PAGINATION } from "@/config/limits";
import { listPublicReports } from "@/services/data-client";
import type { ItemReport } from "@/types";
import { compareReportsByLatestListing } from "@/utils/validation";

export default function LandingPage() {
  const [recentReports, setRecentReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);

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

  const recoveredCount = recentReports.filter(
    (r) => r.status === "recovered"
  ).length;
  const visibleRecent = [...recentReports]
    .sort(compareReportsByLatestListing)
    .slice(0, PAGINATION.recentPreviewCount);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-10">
      {/* Editorial Hero */}
      <section
        aria-labelledby="hero-heading"
        className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
      >
        <div className="lg:col-span-7 flex flex-col gap-6">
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

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/report/lost" className="ofi-btn-primary px-6 py-2.5">
              Report lost item
            </Link>
            <Link href="/report/found" className="ofi-btn-secondary px-6 py-2.5">
              Report found item
            </Link>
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

        {/* Right Editorial Upload Prompt Card */}
        <div className="lg:col-span-5">
          <figure className="ofi-card-muted p-4 flex flex-col gap-3">
            <div className="w-full min-h-[20rem] sm:min-h-[24rem] rounded-[6px] border border-dashed border-[var(--ofi-outline)] bg-[var(--ofi-oat-low)] flex flex-col items-center justify-center p-6 sm:p-8 text-center gap-4">
              <div className="h-14 w-14 rounded-full bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] flex items-center justify-center">
                <Camera className="h-7 w-7" aria-hidden="true" />
              </div>
              <div className="space-y-1.5 max-w-sm">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
                  AI photo identification
                </p>
                <p className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
                  Upload a picture of your item
                </p>
                <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
                  Share a photo of what you lost or found. Gemini Vision reads
                  what the image contains—brand, colors, logos, and clues—right
                  underneath your picture.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <Link
                  href="/report/lost"
                  className="ofi-btn-primary px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload lost photo</span>
                </Link>
                <Link
                  href="/report/found"
                  className="ofi-btn-secondary px-4 py-2 text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Upload found photo</span>
                </Link>
              </div>
            </div>
            <figcaption className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span className="text-[var(--ofi-stone)] truncate">
                AI Vision · Identifies objects &amp; verifies clues privately
              </span>
              <span className="font-mono text-[var(--ofi-primary-ink)] font-medium tabular-nums shrink-0">
                {recoveredCount > 0
                  ? `${recoveredCount} reunited`
                  : `${recentReports.length} active`}
              </span>
            </figcaption>
          </figure>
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
          <Link href="/explore" className="ofi-btn-secondary">
            <span>View all items</span>
            <ArrowRight className="h-4 w-4 text-[var(--ofi-stone)]" aria-hidden="true" />
          </Link>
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
        ) : visibleRecent.length === 0 ? (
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
        ) : (
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-5 list-none m-0 p-0">
            {visibleRecent.map((report) => (
              <li key={report.id} className="min-w-0">
                <CaseCard report={report} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

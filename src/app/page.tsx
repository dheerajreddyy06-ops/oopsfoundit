"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CaseCard } from "@/components/CaseCard";
import { listPublicReports } from "@/services/data-client";
import type { ItemReport } from "@/types";

export default function LandingPage() {
  const [recentReports, setRecentReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    listPublicReports(24)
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

  const showcaseWithPhoto = recentReports.find((r) => Boolean(r.imageUrl));
  const recoveredCount = recentReports.filter(
    (r) => r.status === "recovered"
  ).length;
  const visibleRecent = recentReports.slice(0, 3);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-12 space-y-12">
      {/* Asymmetrical Editorial Hero (matching home_reclaim) */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-7 flex flex-col gap-6">
          <div className="flex flex-col gap-4">
            <span className="text-xs font-medium uppercase tracking-wider text-[#7D3926]">
              Oops! Found It · AI-assisted lost &amp; found
            </span>
            <h1 className="font-serif text-[32px] sm:text-[40px] lg:text-[44px] font-medium tracking-tight text-[#1F1E1B] leading-[1.12] text-balance">
              Lost things, quietly found.
            </h1>
            <p className="text-base text-[#5C5850] leading-relaxed max-w-prose">
              Losing something personal is stressful enough. Oops! Found It
              privately compares your description with items turned in across
              your community, verifies ownership without exposing private clues,
              and arranges a safe handover.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/report/lost"
              className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-[6px] bg-[#2D4A3E] text-sm font-medium text-white hover:bg-[#1E332A] transition-colors"
            >
              Report lost item
            </Link>
            <Link
              href="/report/found"
              className="inline-flex items-center justify-center min-h-[44px] px-6 py-2.5 rounded-[6px] bg-white text-[#1F1E1B] border border-[#E4DFD3] text-sm font-medium hover:bg-[#F5F1E8] transition-colors"
            >
              Report found item
            </Link>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1 min-h-[44px] px-2 text-sm font-medium text-[#7D3926] hover:underline"
            >
              <span>Browse items</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {/* Editorial Three-Step Summary */}
          <div className="pt-6 mt-2 border-t border-[#E4DFD3] grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[#1F1E1B]">
                Describe privately
              </span>
              <p className="text-sm text-[#5C5850] leading-relaxed">
                Share a photo or brief note — secret verification clues stay
                hidden.
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[#1F1E1B]">
                Quiet matching
              </span>
              <p className="text-sm text-[#5C5850] leading-relaxed">
                Gemini compares visual traits, descriptions, place, and timing.
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[13px] font-medium text-[#1F1E1B]">
                Verified handover
              </span>
              <p className="text-sm text-[#5C5850] leading-relaxed">
                Answer the finder&apos;s security check and unlock pickup
                instructions.
              </p>
            </div>
          </div>
        </div>

        {/* Right Editorial Showcase Frame */}
        <div className="lg:col-span-5">
          <figure className="bg-[#F5F1E8] border border-[#E4DFD3] rounded-[10px] p-4 flex flex-col gap-3">
            {showcaseWithPhoto?.imageUrl ? (
              <img
                src={showcaseWithPhoto.imageUrl}
                alt={showcaseWithPhoto.title}
                className="w-full h-80 sm:h-96 object-cover rounded-[6px] border border-[#E4DFD3] bg-white"
              />
            ) : (
              <div className="w-full h-80 sm:h-96 rounded-[6px] border border-[#E4DFD3] bg-[#EDE7DC]/70 flex flex-col items-center justify-center p-8 text-center gap-4">
                <svg
                  className="w-28 h-28 text-[#2D4A3E]"
                  viewBox="0 0 120 120"
                  fill="none"
                  aria-hidden="true"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="46"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  <rect
                    x="36"
                    y="40"
                    width="48"
                    height="36"
                    rx="6"
                    fill="#FAF8F4"
                    stroke="currentColor"
                    strokeWidth="2"
                  />
                  <circle
                    cx="60"
                    cy="58"
                    r="9"
                    stroke="#B85D43"
                    strokeWidth="2"
                  />
                  <path
                    d="M46 40l4-6h20l4 6"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
                <div className="space-y-1 max-w-xs">
                  <p className="font-serif text-lg font-medium text-[#1F1E1B]">
                    Community recovery ledger
                  </p>
                  <p className="text-xs text-[#5C5850]">
                    Upload a photograph when reporting to let Gemini spot colors,
                    brands, and subtle marks automatically.
                  </p>
                </div>
              </div>
            )}
            <figcaption className="flex items-center justify-between gap-2 pt-1 text-xs">
              <span className="text-[#5C5850] truncate">
                {showcaseWithPhoto
                  ? `Latest photo · ${showcaseWithPhoto.title}`
                  : "Private verification · Human-confirmed handover"}
              </span>
              <span className="font-mono text-[#2D4A3E] font-medium tabular-nums shrink-0">
                {recoveredCount > 0
                  ? `${recoveredCount} reunited`
                  : `${recentReports.length} active`}
              </span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Recently Logged Items */}
      <section className="space-y-5 pt-2 border-t border-[#E4DFD3]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-0.5">
            <h2 className="font-serif text-2xl font-medium text-[#1F1E1B]">
              Recently logged items
            </h2>
            <p className="text-sm text-[#5C5850]">
              Spot your belonging? Start a private verification check directly.
            </p>
          </div>
          <Link
            href="/explore"
            className="inline-flex items-center gap-1.5 min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-sm font-medium text-[#1F1E1B] hover:bg-[#F5F1E8] transition-colors"
          >
            <span>View all items</span>
            <ArrowRight className="h-4 w-4 text-[#5C5850]" />
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-80 rounded-[10px] border border-[#E4DFD3] bg-white animate-pulse"
              />
            ))}
          </div>
        ) : visibleRecent.length === 0 ? (
          <div className="rounded-[10px] border border-[#E4DFD3] bg-white p-10 text-center space-y-3">
            <p className="font-serif text-xl font-medium text-[#1F1E1B]">
              No items logged yet.
            </p>
            <p className="text-sm text-[#5C5850] max-w-md mx-auto">
              Log a lost or found item in 30 seconds, or open Demo mode to try
              matching immediately.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <Link
                href="/report/lost"
                className="inline-flex items-center min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-5 text-sm font-medium text-white hover:bg-[#1E332A]"
              >
                Report lost item
              </Link>
              <Link
                href="/auth"
                className="inline-flex items-center min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] px-5 text-sm font-medium text-[#1F1E1B] hover:bg-[#EDE7DC]"
              >
                Try demo workspace
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {visibleRecent.map((report) => (
              <CaseCard key={report.id} report={report} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

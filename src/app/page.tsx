"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CaseCard } from "@/components/CaseCard";
import { GlassShardHero } from "@/components/GlassShardHero";
import { PAGINATION } from "@/config/limits";
import { listPublicReports } from "@/services/data-client";
import type { ItemReport } from "@/types";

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

  const showcaseWithPhoto = recentReports.find((r) => Boolean(r.imageUrl));
  const recoveredCount = recentReports.filter(
    (r) => r.status === "recovered"
  ).length;
  const activeCount = recentReports.filter((r) => r.status !== "recovered").length;
  const visibleRecent = recentReports.slice(0, PAGINATION.recentPreviewCount);

  return (
    <div>
      <GlassShardHero
        totalReports={recentReports.length}
        recoveredCount={recoveredCount}
        activeCount={activeCount}
        latestPhotoReport={showcaseWithPhoto}
      />

      {/* Recently Logged Items */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-12">
        <section aria-labelledby="recent-items-heading" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2
                id="recent-items-heading"
                className="font-serif text-2xl font-medium text-[#1F1E1B]"
              >
                Recently logged items
              </h2>
              <p className="text-sm text-[#5C5850]">
                Spot your belonging? Start a private verification check
                directly.
              </p>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1.5 min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-sm font-medium text-[#1F1E1B] hover:bg-[#F5F1E8] transition-colors"
            >
              <span>View all items</span>
              <ArrowRight className="h-4 w-4 text-[#5C5850]" aria-hidden="true" />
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
                Log a lost or found item in 30 seconds, or open Demo mode to
                try matching immediately.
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
    </div>
  );
}

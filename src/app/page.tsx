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
                className="text-2xl font-medium text-[#F2F2F5]"
              >
                Recently logged items
              </h2>
              <p className="text-sm text-[#B8B8BE]">
                Spot your belonging? Start a private verification check
                directly.
              </p>
            </div>
            <Link
              href="/explore"
              className="inline-flex items-center gap-1.5 min-h-[44px] rounded-[6px] border border-white/15 bg-[#17171B] px-4 text-sm font-medium text-[#ECECF0] hover:border-white/30 hover:text-white transition-colors"
            >
              <span>View all items</span>
              <ArrowRight className="h-4 w-4 text-[#B8B8BE]" aria-hidden="true" />
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-80 rounded-[12px] border border-white/10 bg-[#17171B] animate-pulse"
                />
              ))}
            </div>
          ) : visibleRecent.length === 0 ? (
            <div className="glass-panel rounded-[12px] p-10 text-center space-y-3">
              <p className="text-xl font-medium text-[#F2F2F5]">
                No items logged yet.
              </p>
              <p className="text-sm text-[#B8B8BE] max-w-md mx-auto">
                Log a lost or found item in 30 seconds, or open Demo mode to
                try matching immediately.
              </p>
              <div className="pt-2 flex flex-wrap justify-center gap-3">
                <Link
                  href="/report/lost"
                  className="inline-flex items-center min-h-[44px] rounded-[6px] bg-[#F4F4F6] px-5 text-sm font-medium text-[#050507] hover:bg-[#36D67E]"
                >
                  Report lost item
                </Link>
                <Link
                  href="/auth"
                  className="inline-flex items-center min-h-[44px] rounded-[6px] border border-white/20 bg-white/5 px-5 text-sm font-medium text-[#ECECF0] hover:bg-white/10"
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

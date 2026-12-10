"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CaseCard } from "@/components/CaseCard";
import { ClaimModal } from "@/components/ClaimModal";
import { PAGINATION } from "@/config/limits";
import { ITEM_CATEGORIES } from "@/config/matching";
import {
  claimFoundReportDirectly,
  listPublicReportsPage,
} from "@/services/data-client";
import type { ItemReport, ReportStatus, ReportType } from "@/types";

function ExploreContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, getCallerSession, refreshNotifications } = useAuth();

  const [reports, setReports] = useState<ItemReport[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [queryText, setQueryText] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | ReportType>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<"all" | ReportStatus>("all");

  const [claimTarget, setClaimTarget] = useState<ItemReport | null>(null);
  const [claimArea, setClaimArea] = useState("");
  const [claimDesc, setClaimDesc] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(queryText.trim().toLowerCase());
    }, PAGINATION.searchDebounceMs);
    return () => clearTimeout(timer);
  }, [queryText]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listPublicReportsPage(PAGINATION.explorePageSize)
      .then((page) => {
        if (active) {
          setReports(page.reports);
          setHasMore(page.hasMore);
          setNextCursor(page.nextCursor);
        }
      })
      .catch(() => {
        if (active) setError("Unable to load items right now.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const claimId = searchParams.get("claim");
    if (!claimId || loading || reports.length === 0) return;

    const target = reports.find((r) => r.id === claimId);
    if (!target) return;

    if (!user) {
      router.push("/auth");
      return;
    }

    if (
      target.type === "found" &&
      target.status !== "recovered" &&
      target.ownerId !== user.uid
    ) {
      setClaimTarget(target);
      setClaimArea("");
      setClaimDesc("");
      setClaimError(null);
      router.replace("/explore", { scroll: false });
    }
  }, [loading, reports, router, searchParams, user]);

  async function handleLoadMore() {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await listPublicReportsPage(PAGINATION.explorePageSize, nextCursor);
      setReports((prev) => {
        const seen = new Set(prev.map((r) => r.id));
        return [...prev, ...page.reports.filter((r) => !seen.has(r.id))];
      });
      setHasMore(page.hasMore);
      setNextCursor(page.nextCursor);
    } catch {
      setError("Could not load additional items right now.");
    } finally {
      setLoadingMore(false);
    }
  }

  const filtered = useMemo(() => {
    const q = debouncedQuery;
    return reports.filter((r) => {
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (categoryFilter !== "All" && r.category !== categoryFilter) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!q) return true;
      const haystack = [
        r.title,
        r.description,
        r.category,
        r.locationArea,
        r.locationLandmark,
        r.caseNumber,
        ...r.extractedAttributes.colors,
        r.extractedAttributes.brandOrModel,
        ...r.extractedAttributes.distinguishingMarks,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [categoryFilter, debouncedQuery, reports, statusFilter, typeFilter]);

  function openClaimModal(report: ItemReport) {
    if (!user) {
      router.push("/auth");
      return;
    }
    setClaimTarget(report);
    setClaimArea("");
    setClaimDesc("");
    setClaimError(null);
  }

  async function handleClaimSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!claimTarget) return;
    const session = getCallerSession();
    if (!session) {
      router.push("/auth");
      return;
    }

    setClaiming(true);
    setClaimError(null);
    try {
      const { match } = await claimFoundReportDirectly(session, claimTarget, {
        locationArea: claimArea,
        locationLandmark: "",
        description: claimDesc,
      });
      await refreshNotifications();
      setClaimTarget(null);
      router.push(`/matches/${match.id}`);
    } catch (err) {
      setClaimError(
        err instanceof Error ? err.message : "Could not start claim."
      );
    } finally {
      setClaiming(false);
    }
  }

  function renderCardAction(report: ItemReport) {
    if (report.status === "recovered") {
      return (
        <div className="min-h-[44px] flex items-center justify-center rounded-[6px] border border-emerald-400/30 bg-emerald-500/15 px-3 text-xs font-medium text-emerald-300">
          Returned to owner
        </div>
      );
    }

    if (user && report.ownerId === user.uid) {
      return (
        <Link
          href="/dashboard"
          className="min-h-[44px] flex items-center justify-center w-full rounded-[6px] border border-white/20 bg-white/5 px-3 text-xs font-medium text-[#ECECF0] hover:bg-white/10 transition-colors"
        >
          Your post · Open dashboard
        </Link>
      );
    }

    if (report.type === "found") {
      return (
        <button
          type="button"
          onClick={() => openClaimModal(report)}
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#F4F4F6] px-4 text-xs font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>This is mine</span>
        </button>
      );
    }

    return (
      <Link
        href="/report/found"
        className="min-h-[44px] flex items-center justify-center w-full rounded-[6px] border border-white/20 bg-white/5 px-4 text-xs font-medium text-[#ECECF0] hover:bg-white/10 transition-colors"
      >
        I found something similar
      </Link>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-1">
          <span className="text-xs font-mono font-medium uppercase tracking-wider text-[#C9BEFF]">
            Community ledger
          </span>
          <h1 className="text-[30px] lg:text-[38px] font-semibold tracking-tight text-[#F2F2F5]">
            Browse lost &amp; found items
          </h1>
          <p className="text-sm text-[#B8B8BE]">
            Spot your item? Select <strong className="text-[#F2F2F5]">This is mine</strong> to answer a
            private verification question.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/report/lost"
            className="inline-flex items-center min-h-[44px] rounded-[6px] bg-[#F4F4F6] px-4 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors"
          >
            Report lost item
          </Link>
          <Link
            href="/report/found"
            className="inline-flex items-center min-h-[44px] rounded-[6px] border border-white/20 bg-white/5 px-4 text-sm font-medium text-[#ECECF0] hover:bg-white/10 transition-colors"
          >
            Report found item
          </Link>
        </div>
      </header>

      {/* Glass Filter Bar */}
      <section
        aria-label="Filter reports"
        className="glass-panel rounded-[14px] p-4 space-y-3"
      >
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="explore-search" className="sr-only">
              Search lost and found items
            </label>
            <Search
              className="h-4 w-4 text-[#B8B8BE] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="explore-search"
              name="explore-search"
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search items, colors, brands, or places..."
              className="glass-input min-h-[44px] w-full rounded-[8px] pl-10 pr-9 py-2 text-sm"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQueryText("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#B8B8BE] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Report type filter"
            className="inline-flex items-center rounded-[8px] border border-white/15 bg-[#0D0D11]/90 p-1 shrink-0"
          >
            {[
              { id: "all" as const, label: "All" },
              { id: "found" as const, label: "Found" },
              { id: "lost" as const, label: "Lost" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={typeFilter === t.id}
                onClick={() => setTypeFilter(t.id)}
                className={`min-h-[34px] px-3.5 rounded-[6px] text-xs font-medium transition-colors cursor-pointer ${
                  typeFilter === t.id
                    ? "bg-white/15 text-[#F2F2F5] border border-white/20"
                    : "text-[#B8B8BE] hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <label htmlFor="explore-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="explore-status-filter"
            name="explore-status-filter"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | ReportStatus)
            }
            aria-label="Filter by status"
            className="glass-input min-h-[44px] rounded-[8px] bg-[#0D0D11] px-3 py-2 text-xs font-medium text-[#ECECF0]"
          >
            <option value="all" className="bg-[#0D0D11] text-[#ECECF0]">All statuses</option>
            <option value="active" className="bg-[#0D0D11] text-[#ECECF0]">Active</option>
            <option value="matched" className="bg-[#0D0D11] text-[#ECECF0]">Potential match</option>
            <option value="recovered" className="bg-[#0D0D11] text-[#ECECF0]">Returned</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Category filter"
            className="flex flex-wrap gap-1.5"
          >
            {["All", ...ITEM_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? "bg-[#36D67E] text-[#050507] border-[#36D67E] font-semibold"
                    : "bg-white/5 text-[#B8B8BE] border-white/15 hover:bg-white/10 hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          {!loading && (
            <p
              aria-live="polite"
              className="text-xs text-[#B8B8BE] tabular-nums"
            >
              Showing {filtered.length} {filtered.length === 1 ? "item" : "items"}
            </p>
          )}
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-rose-400/35 bg-rose-950/60 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="glass-panel h-80 rounded-[14px] animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="glass-panel rounded-[14px] p-12 text-center space-y-3">
          <p className="text-xl font-semibold text-[#F2F2F5]">
            No matching items found
          </p>
          <p className="text-sm text-[#B8B8BE] max-w-md mx-auto">
            Try clearing your search filters, or log a new lost or found report.
          </p>
          <button
            type="button"
            onClick={() => {
              setQueryText("");
              setTypeFilter("all");
              setCategoryFilter("All");
              setStatusFilter("all");
            }}
            className="min-h-[44px] rounded-[6px] border border-white/20 bg-white/5 px-4 text-xs font-medium text-[#ECECF0] hover:bg-white/10 cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((report) => (
              <CaseCard
                key={report.id}
                report={report}
                actionSlot={renderCardAction(report)}
              />
            ))}
          </div>

          {hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
                className="min-h-[44px] inline-flex items-center gap-2 rounded-[6px] border border-white/20 bg-white/5 px-5 text-xs font-medium text-[#ECECF0] hover:bg-white/10 cursor-pointer disabled:opacity-60"
              >
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{loadingMore ? "Loading..." : "Load more items"}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {claimTarget && (
        <ClaimModal
          target={claimTarget}
          claimArea={claimArea}
          claimDesc={claimDesc}
          claiming={claiming}
          claimError={claimError}
          onClaimAreaChange={setClaimArea}
          onClaimDescChange={setClaimDesc}
          onClose={() => setClaimTarget(null)}
          onSubmit={handleClaimSubmit}
        />
      )}
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-16 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#36D67E]" />
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}

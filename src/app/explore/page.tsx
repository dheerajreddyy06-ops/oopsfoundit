"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CaseCard } from "@/components/CaseCard";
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
    }, 200);
    return () => clearTimeout(timer);
  }, [queryText]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listPublicReportsPage(24)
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
      const page = await listPublicReportsPage(24, nextCursor);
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
        <div className="min-h-[44px] flex items-center justify-center rounded-[6px] bg-[#E6F0EA] px-3 text-xs font-medium text-[#1B4332]">
          Returned to owner
        </div>
      );
    }

    if (user && report.ownerId === user.uid) {
      return (
        <Link
          href="/dashboard"
          className="min-h-[44px] flex items-center justify-center w-full rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] px-3 text-xs font-medium text-[#1F1E1B] hover:bg-[#EDE7DC] transition-colors"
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
          className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#2D4A3E] px-4 text-xs font-medium text-white hover:bg-[#1E332A] transition-colors cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>This is mine</span>
        </button>
      );
    }

    return (
      <Link
        href="/report/found"
        className="min-h-[44px] flex items-center justify-center w-full rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-xs font-medium text-[#1F1E1B] hover:bg-[#F5F1E8] transition-colors"
      >
        I found something similar
      </Link>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E4DFD3] pb-6">
        <div className="space-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-[#7D3926]">
            Community ledger
          </span>
          <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[#1F1E1B]">
            Browse lost &amp; found items
          </h1>
          <p className="text-sm text-[#5C5850]">
            Spot your item? Select <strong>This is mine</strong> to answer a
            private verification question.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/report/lost"
            className="inline-flex items-center min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-4 text-sm font-medium text-white hover:bg-[#1E332A]"
          >
            Report lost item
          </Link>
          <Link
            href="/report/found"
            className="inline-flex items-center min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-sm font-medium text-[#1F1E1B] hover:bg-[#F5F1E8]"
          >
            Report found item
          </Link>
        </div>
      </div>

      {/* Editorial Filter Bar */}
      <div className="rounded-[10px] border border-[#E4DFD3] bg-white p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="explore-search" className="sr-only">
              Search lost and found items
            </label>
            <Search className="h-4 w-4 text-[#78736A] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              id="explore-search"
              name="explore-search"
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search items, colors, brands, or places..."
              className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] pl-10 pr-9 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:bg-white focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQueryText("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#5C5850] hover:text-[#1F1E1B] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="inline-flex items-center rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] p-1 shrink-0">
            {[
              { id: "all" as const, label: "All" },
              { id: "found" as const, label: "Found" },
              { id: "lost" as const, label: "Lost" },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTypeFilter(t.id)}
                className={`min-h-[34px] px-3.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
                  typeFilter === t.id
                    ? "bg-white text-[#1F1E1B] border border-[#E4DFD3]"
                    : "text-[#5C5850] hover:text-[#1F1E1B]"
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
            className="min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] px-3 py-2 text-xs font-medium text-[#1F1E1B] focus:bg-white focus:border-[#2D4A3E] focus:outline-none"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="matched">Potential match</option>
            <option value="recovered">Returned</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {["All", ...ITEM_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-medium border transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? "bg-[#2D4A3E] text-white border-[#2D4A3E]"
                  : "bg-[#FAF8F4] text-[#5C5850] border-[#E4DFD3] hover:bg-[#F5F1E8] hover:text-[#1F1E1B]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-[6px] border border-[#A63D2D]/30 bg-[#FAE8E4] p-4 text-sm text-[#7A281C]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-80 rounded-[10px] border border-[#E4DFD3] bg-white animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-[10px] border border-[#E4DFD3] bg-white p-12 text-center space-y-3">
          <p className="font-serif text-xl font-medium text-[#1F1E1B]">
            No matching items found
          </p>
          <p className="text-sm text-[#5C5850] max-w-md mx-auto">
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
            className="min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] px-4 text-xs font-medium text-[#1F1E1B] hover:bg-[#EDE7DC] cursor-pointer"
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
                className="min-h-[44px] inline-flex items-center gap-2 rounded-[6px] border border-[#E4DFD3] bg-white px-5 text-xs font-medium text-[#1F1E1B] hover:bg-[#F5F1E8] cursor-pointer disabled:opacity-60"
              >
                {loadingMore && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{loadingMore ? "Loading..." : "Load more items"}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Simple 2-Field Claim Modal */}
      {claimTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1E1B]/50 p-4"
        >
          <div className="w-full max-w-md rounded-[10px] border border-[#E4DFD3] bg-white p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-medium uppercase tracking-wider text-[#7D3926]">
                  Ownership check
                </span>
                <h2
                  id="claim-modal-title"
                  className="font-serif text-2xl font-medium text-[#1F1E1B] mt-0.5"
                >
                  Claim: {claimTarget.title}
                </h2>
                <p className="text-xs text-[#5C5850] mt-1">
                  Share whatever you remember so we can unlock the finder&apos;s
                  private verification prompt.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClaimTarget(null)}
                aria-label="Close claim dialog"
                className="rounded-[6px] p-2 text-[#5C5850] hover:bg-[#F5F1E8] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {claimError && (
              <div className="rounded-[6px] border border-[#A63D2D]/30 bg-[#FAE8E4] p-3 text-xs text-[#7A281C]">
                {claimError}
              </div>
            )}

            <form
              onSubmit={(e) => void handleClaimSubmit(e)}
              className="space-y-4"
            >
              <div>
                <label
                  htmlFor="claim-description"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  What do you remember about your item? *
                </label>
                <textarea
                  id="claim-description"
                  name="claim-description"
                  rows={3}
                  required
                  value={claimDesc}
                  onChange={(e) => setClaimDesc(e.target.value)}
                  placeholder="Color, brand, stickers, wear, or approximate place..."
                  className="w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>

              <div>
                <label
                  htmlFor="claim-location"
                  className="block text-[13px] font-medium text-[#1F1E1B] mb-1.5"
                >
                  Where did you lose it? (optional)
                </label>
                <input
                  id="claim-location"
                  name="claim-location"
                  type="text"
                  value={claimArea}
                  onChange={(e) => setClaimArea(e.target.value)}
                  placeholder="Leave blank if you aren't sure"
                  className="min-h-[44px] w-full rounded-[6px] border border-[#E4DFD3] bg-white px-3 py-2 text-sm text-[#1F1E1B] placeholder:text-[#78736A] focus:border-[#2D4A3E] focus:outline-none focus:ring-2 focus:ring-[#2D4A3E]/30"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-[#E4DFD3]">
                <button
                  type="button"
                  onClick={() => setClaimTarget(null)}
                  className="min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-xs font-medium text-[#5C5850] hover:bg-[#F5F1E8] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={claiming}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-[6px] bg-[#2D4A3E] px-4 text-xs font-medium text-white hover:bg-[#1E332A] cursor-pointer disabled:opacity-60"
                >
                  {claiming && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {claiming ? "Checking..." : "Claim & verify ownership"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-6xl mx-auto px-4 py-16 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#2D4A3E]" />
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}

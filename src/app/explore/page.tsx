"use client";

/**
 * @module app/explore/page
 * Full-width searchable community ledger with debounced keyword search, type/category/status
 * filters, cursor pagination, and accessible direct ClaimModal initiation.
 */
import React, { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, Search, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { CaseCard } from "@/components/report/CaseCard";
import { ClaimModal } from "@/components/report/ClaimModal";
import { PAGINATION } from "@/config/limits";
import { ITEM_CATEGORIES } from "@/config/matching";
import {
  claimFoundReportDirectly,
  listPublicReportsPage,
} from "@/services/data-client";
import type { ItemReport, ReportStatus, ReportType } from "@/types";
import { compareReportsByLatestListing } from "@/utils/validation";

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
          setReports([...page.reports].sort(compareReportsByLatestListing));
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
        return [...prev, ...page.reports.filter((r) => !seen.has(r.id))].sort(
          compareReportsByLatestListing
        );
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
    }).sort(compareReportsByLatestListing);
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
        <div className="min-h-[44px] flex items-center justify-center rounded-[6px] bg-[var(--ofi-success-container)] px-3 text-xs font-medium text-[var(--ofi-success-ink)]">
          Returned to owner
        </div>
      );
    }

    if (user && report.ownerId === user.uid) {
      return (
        <Link
          href="/dashboard"
          className="w-full ofi-btn-secondary bg-[var(--ofi-oat-low)] text-xs"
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
          className="w-full ofi-btn-primary text-xs"
        >
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          <span>This is mine</span>
        </button>
      );
    }

    return (
      <Link href="/report/found" className="w-full ofi-btn-secondary text-xs">
        I found something similar
      </Link>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 space-y-6">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--ofi-border)] pb-6">
        <div className="space-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
            Community ledger
          </span>
          <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[var(--ofi-ink)]">
            Browse lost &amp; found items
          </h1>
          <p className="text-sm text-[var(--ofi-stone)]">
            Spot your item? Select <strong>This is mine</strong> to answer a
            private verification question.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link href="/report/lost" className="ofi-btn-primary px-4">
            Report lost item
          </Link>
          <Link href="/report/found" className="ofi-btn-secondary px-4">
            Report found item
          </Link>
        </div>
      </header>

      {/* Filter Bar */}
      <search aria-label="Filter community reports" className="block ofi-card p-4 space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="explore-search" className="sr-only">
              Search lost and found items
            </label>
            <Search
              className="h-4 w-4 text-[var(--ofi-stone)] absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="explore-search"
              name="explore-search"
              type="search"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search items, colors, brands, or places..."
              className="ofi-input bg-[var(--ofi-oat-low)] pl-10 pr-10"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQueryText("")}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center justify-center min-w-[36px] min-h-[36px] rounded-[4px] text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Report type filter"
            className="inline-flex items-center rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-1 shrink-0"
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
                className={`min-h-[34px] px-3.5 rounded-[4px] text-xs font-medium transition-colors cursor-pointer ${
                  typeFilter === t.id
                    ? "bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)]"
                    : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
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
            className="ofi-input md:w-auto bg-[var(--ofi-oat-low)] text-xs font-medium"
          >
            <option value="all">All statuses</option>
            <option value="active">Active</option>
            <option value="matched">Potential match</option>
            <option value="recovered">Returned</option>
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
                    ? "bg-[var(--ofi-primary)] text-white border-[var(--ofi-primary)]"
                    : "bg-[var(--ofi-bg)] text-[var(--ofi-stone)] border-[var(--ofi-border)] hover:bg-[var(--ofi-oat-low)] hover:text-[var(--ofi-ink)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          {!loading && (
            <p
              aria-live="polite"
              className="text-xs text-[var(--ofi-stone)] tabular-nums"
            >
              Showing {filtered.length} {filtered.length === 1 ? "item" : "items"}
            </p>
          )}
        </div>
      </search>

      {error && (
        <div role="alert" className="ofi-alert-error">
          {error}
        </div>
      )}

      {loading ? (
        <div
          role="status"
          aria-busy="true"
          aria-label="Loading reported items"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5"
        >
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-80 ofi-card animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="ofi-card p-12 text-center space-y-3">
          <p className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
            No matching items found
          </p>
          <p className="text-sm text-[var(--ofi-stone)] max-w-md mx-auto">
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
            className="ofi-btn-secondary bg-[var(--ofi-oat-low)] text-xs"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <section aria-labelledby="explore-results-heading" className="space-y-6">
          <h2 id="explore-results-heading" className="sr-only">
            Reported items list
          </h2>
          <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 list-none m-0 p-0">
            {filtered.map((report) => (
              <li key={report.id} className="min-w-0">
                <CaseCard
                  report={report}
                  actionSlot={renderCardAction(report)}
                />
              </li>
            ))}
          </ul>

          {hasMore && (
            <div className="flex justify-center">
              <button
                type="button"
                disabled={loadingMore}
                aria-busy={loadingMore}
                onClick={() => void handleLoadMore()}
                className="ofi-btn-secondary text-xs px-5"
              >
                {loadingMore && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>{loadingMore ? "Loading..." : "Load more items"}</span>
              </button>
            </div>
          )}
        </section>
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
        <div
          role="status"
          aria-live="polite"
          className="w-full px-4 py-16 flex items-center justify-center"
        >
          <Loader2
            className="h-6 w-6 animate-spin text-[var(--ofi-primary-ink)]"
            aria-hidden="true"
          />
        </div>
      }
    >
      <ExploreContent />
    </Suspense>
  );
}

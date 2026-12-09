"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Compass, Loader2, Search, ShieldCheck, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CaseCard } from "@/components/CaseCard";
import { ITEM_CATEGORIES } from "@/config/matching";
import {
  claimFoundReportDirectly,
  listPublicReports,
} from "@/services/data-client";
import type { ItemReport, ReportStatus, ReportType } from "@/types";

export default function ExplorePage() {
  const router = useRouter();
  const { user, getCallerSession, refreshNotifications } = useAuth();

  const [reports, setReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [queryText, setQueryText] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | ReportType>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<"all" | ReportStatus>("all");

  // Direct claim modal state for Found reports
  const [claimTarget, setClaimTarget] = useState<ItemReport | null>(null);
  const [claimArea, setClaimArea] = useState("");
  const [claimLandmark, setClaimLandmark] = useState("");
  const [claimDesc, setClaimDesc] = useState("");
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listPublicReports()
      .then((data) => {
        if (active) setReports(data);
      })
      .catch(() => {
        if (active) setError("Unable to load public casefiles right now.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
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
  }, [categoryFilter, queryText, reports, statusFilter, typeFilter]);

  function openClaimModal(report: ItemReport) {
    if (!user) {
      router.push("/auth");
      return;
    }
    setClaimTarget(report);
    setClaimArea("");
    setClaimLandmark("");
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
        locationLandmark: claimLandmark,
        description: claimDesc,
      });
      await refreshNotifications();
      setClaimTarget(null);
      router.push(`/matches/${match.id}`);
    } catch (err) {
      setClaimError(
        err instanceof Error ? err.message : "Could not initiate claim."
      );
    } finally {
      setClaiming(false);
    }
  }

  function renderCardAction(report: ItemReport) {
    if (report.status === "recovered") {
      return (
        <div className="rounded-lg bg-[#ECFDF5] border border-[#059669]/25 px-3 py-2 text-center text-xs font-semibold text-[#059669]">
          Case Closed • Recovered
        </div>
      );
    }

    if (user && report.ownerId === user.uid) {
      return (
        <Link
          href="/dashboard"
          className="block w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-center text-xs font-semibold text-[#0F172A] hover:bg-[#F3EFE6] transition-colors"
        >
          Your Listing → Open Dashboard
        </Link>
      );
    }

    if (report.type === "found") {
      return (
        <button
          type="button"
          onClick={() => openClaimModal(report)}
          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#D97706] px-3 py-2 text-xs font-semibold text-white hover:bg-[#B45309] transition-colors cursor-pointer"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>This Is Mine — Claim &amp; Verify</span>
        </button>
      );
    }

    return (
      <Link
        href="/report/found"
        className="block w-full rounded-lg bg-[#0F172A] px-3 py-2 text-center text-xs font-semibold text-white hover:bg-[#1E293B] transition-colors"
      >
        I Found Something Similar
      </Link>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#B45309]">
            <Compass className="h-3.5 w-3.5" />
            <span>Public Case Ledger</span>
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A] mt-1">
            Explore Lost &amp; Found Reports
          </h1>
          <p className="text-sm text-[#475569] mt-1">
            Search public casefiles or claim a Found listing directly to start AI matching and private ownership verification.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/report/lost"
            className="rounded-lg bg-[#D97706] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#B45309]"
          >
            Report Lost
          </Link>
          <Link
            href="/report/found"
            className="rounded-lg bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1E293B]"
          >
            Report Found
          </Link>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-[#E7E2D8] bg-white p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-[#475569] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search items, colors, brands, landmarks (e.g. Sony, Central Station)..."
              className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] pl-10 pr-9 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQueryText("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center rounded-lg bg-[#F3EFE6] p-1 shrink-0">
            {(["all", "lost", "found"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  typeFilter === t
                    ? "bg-white text-[#0F172A] shadow-xs"
                    : "text-[#475569]"
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "all" | ReportStatus)
            }
            aria-label="Filter by status"
            className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-xs font-medium text-[#0F172A] focus:border-[#D97706] focus:outline-none"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="matched">Match Found</option>
            <option value="recovered">Recovered</option>
          </select>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {["All", ...ITEM_CATEGORIES].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-full px-3 py-1 text-xs font-medium border transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? "bg-[#0F172A] text-white border-[#0F172A]"
                  : "bg-[#FAF8F5] text-[#475569] border-[#E7E2D8] hover:border-[#D97706]"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-80 rounded-xl border border-[#E7E2D8] bg-white animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-12 text-center space-y-3">
          <p className="font-serif text-xl font-semibold text-[#0F172A]">
            No matching casefiles found
          </p>
          <p className="text-sm text-[#475569] max-w-md mx-auto">
            Try clearing your search filters, or submit a new lost or found report to trigger AI cross-matching.
          </p>
          <button
            type="button"
            onClick={() => {
              setQueryText("");
              setTypeFilter("all");
              setCategoryFilter("All");
              setStatusFilter("all");
            }}
            className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F3EFE6] cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((report) => (
            <CaseCard
              key={report.id}
              report={report}
              actionSlot={renderCardAction(report)}
            />
          ))}
        </div>
      )}

      {/* Claim & Verify Modal */}
      {claimTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="claim-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#E7E2D8] bg-white p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#B45309]">
                  Direct Claim • {claimTarget.caseNumber}
                </span>
                <h2
                  id="claim-modal-title"
                  className="font-serif text-2xl font-semibold text-[#0F172A]"
                >
                  Claim &amp; Verify: {claimTarget.title}
                </h2>
                <p className="text-xs text-[#475569] mt-1">
                  Exact details aren&apos;t required—share whatever you remember (color, wear, contents, approximate area) so AI and the finder can assess ownership.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClaimTarget(null)}
                aria-label="Close claim dialog"
                className="rounded-lg p-1.5 text-[#475569] hover:bg-[#F3EFE6] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {claimError && (
              <div className="rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
                {claimError}
              </div>
            )}

            <form onSubmit={(e) => void handleClaimSubmit(e)} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Where did you lose it? (Optional — leave blank if unsure)
                </label>
                <input
                  type="text"
                  value={claimArea}
                  onChange={(e) => setClaimArea(e.target.value)}
                  placeholder={`e.g. Near ${claimTarget.locationArea} (or leave blank)`}
                  className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  Specific Spot / Landmark (Optional)
                </label>
                <input
                  type="text"
                  value={claimLandmark}
                  onChange={(e) => setClaimLandmark(e.target.value)}
                  placeholder="Optional approximate spot"
                  className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569] mb-1">
                  What do you remember about your item? *
                </label>
                <textarea
                  rows={3}
                  required
                  value={claimDesc}
                  onChange={(e) => setClaimDesc(e.target.value)}
                  placeholder="Share whatever you remember—color, brand, case, wear, stickers, or approximate area..."
                  className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setClaimTarget(null)}
                  className="rounded-lg border border-[#E7E2D8] bg-white px-4 py-2 text-xs font-semibold text-[#475569] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={claiming}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer disabled:opacity-60"
                >
                  {claiming && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {claiming
                      ? "Evaluating Match..."
                      : "Run Match & Start Verification"}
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

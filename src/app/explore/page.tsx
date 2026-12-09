"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Compass, Search, X } from "lucide-react";
import { CaseCard } from "@/components/CaseCard";
import { ITEM_CATEGORIES } from "@/config/matching";
import { listPublicReports } from "@/services/data-client";
import type { ItemReport, ReportStatus, ReportType } from "@/types";

export default function ExplorePage() {
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [queryText, setQueryText] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | ReportType>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [statusFilter, setStatusFilter] = useState<"all" | ReportStatus>("all");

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
            Search public casefiles by item name, visual clues, or location. Finder private verification clues remain hidden.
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
            <CaseCard key={report.id} report={report} />
          ))}
        </div>
      )}
    </div>
  );
}

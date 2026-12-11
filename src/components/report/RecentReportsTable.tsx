"use client";

/**
 * @module components/report/RecentReportsTable
 * Accessible, responsive Lost & Found table displaying each item's uploaded photograph
 * in the opening column alongside category, type, location, status, and listing timestamp.
 */
import React from "react";
import Link from "next/link";
import { Clock, MapPin, Tag } from "lucide-react";
import type { ItemReport } from "@/types";
import { formatListingTimestamp } from "@/utils/validation";

interface RecentReportsTableProps {
  reports: ItemReport[];
  caption?: string;
  renderAction?: (report: ItemReport) => React.ReactNode;
}

export function RecentReportsTable({
  reports,
  caption = "Lost and found items ledger with uploaded photos",
  renderAction,
}: RecentReportsTableProps) {
  return (
    <div className="ofi-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] text-[11px] font-medium uppercase tracking-wider text-[var(--ofi-stone)]">
              <th scope="col" className="py-3 pl-4 pr-3">
                Photo
              </th>
              <th scope="col" className="px-3 py-3">
                Item
              </th>
              <th scope="col" className="px-3 py-3">
                Type
              </th>
              <th scope="col" className="px-3 py-3">
                Location
              </th>
              <th scope="col" className="px-3 py-3">
                Status
              </th>
              <th scope="col" className="px-3 py-3">
                Listed
              </th>
              <th scope="col" className="py-3 pl-3 pr-4 text-right">
                Action
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--ofi-border)]">
            {reports.map((report) => {
              const isLost = report.type === "lost";
              const listedLabel = formatListingTimestamp(
                report.createdAt,
                report.eventDate
              );
              return (
                <tr
                  key={report.id}
                  className="hover:bg-[var(--ofi-oat-low)]/60 transition-colors"
                >
                  <td className="py-2.5 pl-4 pr-3 align-middle">
                    {report.imageUrl ? (
                      <img
                        src={report.imageUrl}
                        alt={report.title}
                        loading="lazy"
                        decoding="async"
                        className="h-12 w-12 rounded-[6px] object-cover border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)]"
                      />
                    ) : (
                      <div
                        role="img"
                        aria-label="No photo uploaded"
                        className="h-12 w-12 rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] flex items-center justify-center text-[var(--ofi-stone)]"
                      >
                        <Tag className="h-4 w-4 opacity-70" aria-hidden="true" />
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 align-middle max-w-[16rem]">
                    <div className="font-medium text-[var(--ofi-ink)] truncate">
                      {report.title}
                    </div>
                    <div className="text-xs text-[var(--ofi-stone)] truncate">
                      {report.category} · {report.caseNumber}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        isLost
                          ? "bg-[var(--ofi-error-container)] text-[var(--ofi-error-ink)]"
                          : "bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)]"
                      }`}
                    >
                      {isLost ? "Lost" : "Found"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 align-middle max-w-[12rem] text-xs text-[var(--ofi-stone)]">
                    <span className="inline-flex items-center gap-1 truncate max-w-full">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{report.locationArea}</span>
                    </span>
                  </td>
                  <td className="px-3 py-2.5 align-middle whitespace-nowrap">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        report.status === "recovered"
                          ? "bg-[var(--ofi-success-container)] text-[var(--ofi-success-ink)]"
                          : report.status === "matched"
                            ? "bg-[var(--ofi-warning-container)] text-[var(--ofi-warning-ink)]"
                            : "bg-[var(--ofi-oat)] text-[var(--ofi-stone)]"
                      }`}
                    >
                      {report.status === "recovered"
                        ? "Returned"
                        : report.status === "matched"
                          ? "Potential match"
                          : "Active"}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 align-middle whitespace-nowrap text-xs text-[var(--ofi-ink)] tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5 text-[var(--ofi-primary-ink)] shrink-0" aria-hidden="true" />
                      <time dateTime={report.createdAt || report.eventDate}>
                        {listedLabel}
                      </time>
                    </span>
                  </td>
                  <td className="py-2.5 pl-3 pr-4 align-middle text-right whitespace-nowrap">
                    {renderAction ? (
                      renderAction(report)
                    ) : report.status !== "recovered" ? (
                      <Link
                        href={
                          report.type === "found"
                            ? `/explore?claim=${encodeURIComponent(report.id)}`
                            : `/explore?found=${encodeURIComponent(report.id)}`
                        }
                        className="ofi-btn-secondary px-3 py-1.5 text-xs"
                      >
                        {report.type === "found" ? "This is mine" : "I found this"}
                      </Link>
                    ) : (
                      <span className="text-xs text-[var(--ofi-stone)]">Returned</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

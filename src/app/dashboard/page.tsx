"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bell,
  CheckCheck,
  FileText,
  Loader2,
  PlusCircle,
  Search,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CaseCard } from "@/components/CaseCard";
import { ConfidenceMeter } from "@/components/ConfidenceMeter";
import { SampleCaseSeeder } from "@/components/SampleCaseSeeder";
import {
  getUserDashboardData,
  markNotificationsRead,
  runMatchScanForReport,
} from "@/services/data-client";
import type { ItemReport, MatchRecord, NotificationItem } from "@/types";

type DashTab = "matches" | "reports" | "notifications";

function getFriendlyStatus(match: MatchRecord, isFinder: boolean) {
  if (match.status === "recovered") {
    return {
      label: "Returned",
      cls: "bg-[#ECFDF5] text-[#059669] border-[#059669]/30",
      cta: "View Summary",
    };
  }
  if (match.status === "verified") {
    return {
      label: "Pickup Ready",
      cls: "bg-[#ECFDF5] text-[#059669] border-[#059669]/30",
      cta: "View Pickup & Mark Returned",
    };
  }
  if (match.status === "verification_submitted") {
    return isFinder
      ? {
          label: "Action Needed: Review Answer",
          cls: "bg-[#FEF3C7] text-[#B45309] border-[#D97706]/40",
          cta: "Review & Confirm Owner",
        }
      : {
          label: "Waiting for Finder",
          cls: "bg-[#FAF8F5] text-[#475569] border-[#E7E2D8]",
          cta: "Check Status",
        };
  }
  if (match.status === "rejected") {
    return isFinder
      ? {
          label: "Declined",
          cls: "bg-[#FEF2F2] text-[#DC2626] border-[#DC2626]/30",
          cta: "View Details",
        }
      : {
          label: "Try Answering Again",
          cls: "bg-[#FEF3C7] text-[#B45309] border-[#D97706]/40",
          cta: "Answer Question",
        };
  }
  return isFinder
    ? {
        label: "Waiting for Owner Answer",
        cls: "bg-[#FAF8F5] text-[#475569] border-[#E7E2D8]",
        cta: "View Match",
      }
    : {
        label: "Action Needed: Verify Ownership",
        cls: "bg-[#FEF3C7] text-[#B45309] border-[#D97706]/40",
        cta: "Answer Security Question",
      };
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    loading: authLoading,
    getCallerSession,
    setUnreadNotificationsCount,
  } = useAuth();
  const [tab, setTab] = useState<DashTab>("matches");
  const [reports, setReports] = useState<ItemReport[]>([]);
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanningReportId, setScanningReportId] = useState<string | null>(null);
  const [scanNotice, setScanNotice] = useState<string | null>(null);

  useEffect(() => {
    const t = searchParams.get("tab");
    if (t === "matches" || t === "reports" || t === "notifications") {
      setTab(t);
    } else if (t === "verification") {
      setTab("matches");
    }
  }, [searchParams]);

  function selectTab(nextTab: DashTab) {
    setTab(nextTab);
    router.replace(`/dashboard?tab=${nextTab}`, { scroll: false });
  }

  const loadData = useCallback(async () => {
    const session = getCallerSession();
    if (!session) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getUserDashboardData(session);
      setReports(data.reports);
      setMatches(data.matches);
      setNotifications(data.notifications);
      setUnreadNotificationsCount(
        data.notifications.filter((n) => !n.read).length
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load your activity."
      );
    } finally {
      setLoading(false);
    }
  }, [getCallerSession, setUnreadNotificationsCount]);

  useEffect(() => {
    if (!authLoading) {
      void loadData();
    }
  }, [authLoading, loadData]);

  const reportById = useMemo(() => {
    const map = new Map<string, ItemReport>();
    for (const r of reports) map.set(r.id, r);
    return map;
  }, [reports]);

  const myReports = useMemo(
    () => reports.filter((r) => r.ownerId === user?.uid),
    [reports, user?.uid]
  );

  const unreadNotifs = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  async function handleMarkAllRead() {
    const session = getCallerSession();
    if (!session || unreadNotifs.length === 0) return;
    await markNotificationsRead(
      session,
      unreadNotifs.map((n) => n.id)
    );
    await loadData();
  }

  async function handleRescanReport(report: ItemReport) {
    const session = getCallerSession();
    if (!session) return;
    setScanningReportId(report.id);
    setScanNotice(null);
    setError(null);
    try {
      const found = await runMatchScanForReport(session, report);
      await loadData();
      if (found.length > 0) {
        selectTab("matches");
        setScanNotice(`Found ${found.length} match(es) for ${report.title}!`);
      } else {
        setScanNotice(
          `No new matches found for "${report.title}" yet. Check again later or browse community items.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to scan matches.");
    } finally {
      setScanningReportId(null);
    }
  }

  if (authLoading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#D97706]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0F172A]">
          Sign in to see your activity
        </h1>
        <p className="text-sm text-[#475569]">
          Track your lost and found posts, answer security questions, and view pickup details.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B]"
        >
          Sign In or Try Demo
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-medium text-[#B45309]">
            Signed in as {user.displayName}
          </span>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A] mt-0.5">
            My Activity
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/report/lost"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309]"
          >
            <Search className="h-3.5 w-3.5" />
            <span>I Lost Something</span>
          </Link>
          <Link
            href="/report/found"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E293B]"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>I Found Something</span>
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}
      {scanNotice && (
        <div className="rounded-xl border border-[#D97706]/30 bg-[#FEF3C7]/60 p-4 text-sm text-[#0F172A]">
          {scanNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* 3 Simple Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#E7E2D8] pb-3">
            {[
              {
                id: "matches" as const,
                label: "Matches",
                count: matches.length,
                icon: Sparkles,
              },
              {
                id: "reports" as const,
                label: "My Posts",
                count: myReports.length,
                icon: FileText,
              },
              {
                id: "notifications" as const,
                label: "Alerts",
                count: unreadNotifs.length,
                icon: Bell,
              },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? "bg-[#0F172A] text-white"
                      : "bg-white border border-[#E7E2D8] text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-mono ${
                      active
                        ? "bg-[#D97706] text-white"
                        : "bg-[#F3EFE6] text-[#0F172A]"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-48 rounded-xl border border-[#E7E2D8] bg-white animate-pulse"
                />
              ))}
            </div>
          ) : tab === "matches" ? (
            matches.length === 0 ? (
              <div className="rounded-xl border border-[#E7E2D8] bg-white p-10 text-center space-y-3">
                <p className="font-serif text-xl text-[#0F172A]">
                  No matches yet
                </p>
                <p className="text-sm text-[#475569] max-w-md mx-auto">
                  Post a lost or found item, or browse existing items and click{" "}
                  <strong>This Is Mine</strong>.
                </p>
                <Link
                  href="/explore"
                  className="inline-flex rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white"
                >
                  Browse Items
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {matches.map((match) => {
                  const lost = reportById.get(match.lostReportId);
                  const found = reportById.get(match.foundReportId);
                  const isFinder = match.foundOwnerId === user.uid;
                  const statusInfo = getFriendlyStatus(match, isFinder);

                  return (
                    <article
                      key={match.id}
                      className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-4 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E2D8] pb-3">
                        <span className="text-xs font-semibold text-[#475569]">
                          {isFinder
                            ? "You found this item"
                            : "You are claiming this item"}
                        </span>
                        <span
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${statusInfo.cls}`}
                        >
                          {statusInfo.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] p-3">
                          <span className="text-[10px] font-mono font-bold uppercase text-[#D97706]">
                            LOST POST
                          </span>
                          <p className="font-serif font-semibold text-[#0F172A] mt-0.5">
                            {lost?.title || "Lost Item"}
                          </p>
                          <p className="text-xs text-[#475569] mt-0.5">
                            {lost?.locationArea}
                          </p>
                        </div>

                        <div className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] p-3">
                          <span className="text-[10px] font-mono font-bold uppercase text-[#0F172A]">
                            FOUND POST
                          </span>
                          <p className="font-serif font-semibold text-[#0F172A] mt-0.5">
                            {found?.title || "Found Item"}
                          </p>
                          <p className="text-xs text-[#475569] mt-0.5">
                            {found?.locationArea}
                          </p>
                        </div>
                      </div>

                      <ConfidenceMeter
                        confidenceScore={match.confidenceScore}
                        subScores={match.subScores}
                        matchingMode={match.matchingMode}
                        explanation={match.explanation}
                      />

                      <div className="flex justify-end pt-1">
                        <Link
                          href={`/matches/${match.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] transition-colors"
                        >
                          <span>{statusInfo.cta}</span>
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          ) : tab === "reports" ? (
            myReports.length === 0 ? (
              <div className="rounded-xl border border-[#E7E2D8] bg-white p-10 text-center space-y-3">
                <p className="font-serif text-xl text-[#0F172A]">
                  You haven&apos;t posted any items yet.
                </p>
                <div className="flex justify-center gap-3 pt-1">
                  <Link
                    href="/report/lost"
                    className="rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white"
                  >
                    I Lost Something
                  </Link>
                  <Link
                    href="/report/found"
                    className="rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white"
                  >
                    I Found Something
                  </Link>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myReports.map((r) => (
                  <CaseCard
                    key={r.id}
                    report={r}
                    actionSlot={
                      r.status !== "recovered" ? (
                        <button
                          type="button"
                          disabled={scanningReportId === r.id}
                          onClick={() => void handleRescanReport(r)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F3EFE6] cursor-pointer disabled:opacity-60"
                        >
                          {scanningReportId === r.id ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D97706]" />
                              <span>Checking for Matches...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5 text-[#D97706]" />
                              <span>Check for Matches</span>
                            </>
                          )}
                        </button>
                      ) : undefined
                    }
                  />
                ))}
              </div>
            )
          ) : (
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-semibold text-[#0F172A]">
                  Alerts
                </h2>
                {unreadNotifs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#B45309] hover:text-[#0F172A] cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="text-sm text-[#475569] py-6 text-center">
                  No alerts yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E7E2D8]">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`py-3 flex items-start justify-between gap-3 ${
                        n.read ? "opacity-75" : ""
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          {!n.read && (
                            <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                          )}
                          <p className="text-sm font-semibold text-[#0F172A]">
                            {n.title}
                          </p>
                        </div>
                        <p className="text-xs text-[#475569]">{n.body}</p>
                      </div>
                      {n.relatedMatchId && (
                        <Link
                          href={`/matches/${n.relatedMatchId}`}
                          className="shrink-0 rounded-md border border-[#E7E2D8] bg-[#FAF8F5] px-2.5 py-1 text-xs font-semibold text-[#0F172A] hover:bg-[#F3EFE6]"
                        >
                          Open
                        </Link>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          {tab !== "notifications" && (
            <div className="rounded-xl border border-[#E7E2D8] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-lg font-semibold text-[#0F172A]">
                  Recent Alerts
                </h2>
                {unreadNotifs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="text-[11px] font-semibold text-[#B45309] cursor-pointer"
                  >
                    Clear unread
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="text-xs text-[#475569]">No alerts yet.</p>
              ) : (
                <div className="space-y-2.5">
                  {notifications.slice(0, 3).map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] p-3 space-y-1"
                    >
                      <div className="flex items-center gap-1.5">
                        {!n.read && (
                          <span className="h-2 w-2 rounded-full bg-[#D97706] shrink-0" />
                        )}
                        <p className="text-xs font-semibold text-[#0F172A]">
                          {n.title}
                        </p>
                      </div>
                      <p className="text-[11px] text-[#475569] line-clamp-2">
                        {n.body}
                      </p>
                      {n.relatedMatchId && (
                        <Link
                          href={`/matches/${n.relatedMatchId}`}
                          className="inline-block text-[11px] font-semibold text-[#B45309] hover:underline"
                        >
                          Open →
                        </Link>
                      )}
                    </div>
                  ))}
                  {notifications.length > 3 && (
                    <button
                      type="button"
                      onClick={() => selectTab("notifications")}
                      className="w-full text-center text-xs font-semibold text-[#B45309] hover:underline pt-1 cursor-pointer"
                    >
                      View all {notifications.length} alerts →
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          <SampleCaseSeeder onSeeded={loadData} />
        </aside>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-7xl mx-auto px-4 py-16 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#D97706]" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

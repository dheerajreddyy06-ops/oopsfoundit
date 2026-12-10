"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileText,
  GitCompareArrows,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Tag,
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
      cls: "bg-[#E6F0EA] text-[#1B4332]",
      icon: CheckCircle2,
      cta: "View summary",
    };
  }
  if (match.status === "verified") {
    return {
      label: "Verified match",
      cls: "bg-[#E6F0EA] text-[#1B4332]",
      icon: CheckCircle2,
      cta: "Coordinate pickup",
    };
  }
  if (match.status === "verification_submitted") {
    return isFinder
      ? {
          label: "Review answers",
          cls: "bg-[#FDF3D7] text-[#6B4700]",
          icon: Clock,
          cta: "Review & confirm",
        }
      : {
          label: "Waiting for finder",
          cls: "bg-[#EDE7DC] text-[#5C5850]",
          icon: Clock,
          cta: "Inspect status",
        };
  }
  if (match.status === "rejected") {
    return isFinder
      ? {
          label: "Declined",
          cls: "bg-[#FAE8E4] text-[#7A281C]",
          icon: null,
          cta: "Inspect details",
        }
      : {
          label: "Try again",
          cls: "bg-[#FDF3D7] text-[#6B4700]",
          icon: Clock,
          cta: "Answer prompt",
        };
  }
  return isFinder
    ? {
        label: "Awaiting owner",
        cls: "bg-[#EDE7DC] text-[#5C5850]",
        icon: Clock,
        cta: "Inspect match",
      }
    : {
        label: "Potential match",
        cls: "bg-[#FDF3D7] text-[#6B4700]",
        icon: Clock,
        cta: "Verify ownership",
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

  const highConfidenceCount = useMemo(
    () => matches.filter((m) => m.confidenceScore >= 0.75).length,
    [matches]
  );

  const verifiedOrRecoveredCount = useMemo(
    () =>
      matches.filter(
        (m) => m.status === "verified" || m.status === "recovered"
      ).length,
    [matches]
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
        setScanNotice(`Found ${found.length} match(es) for ${report.title}.`);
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
      <div className="max-w-6xl mx-auto px-4 py-16 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#2D4A3E]" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-medium text-[#1F1E1B]">
          Sign in to view your dashboard
        </h1>
        <p className="text-sm text-[#5C5850]">
          Track your lost and found reports, inspect AI matches, and coordinate
          verified returns.
        </p>
        <Link
          href="/auth"
          className="inline-flex items-center justify-center min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-5 text-sm font-medium text-white hover:bg-[#1E332A]"
        >
          Sign in or try demo
        </Link>
      </div>
    );
  }

  const firstName = user.displayName.split(" ")[0] || user.displayName;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Welcome Heading & Primary Action */}
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[#1F1E1B]">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-[#5C5850] max-w-prose">
            Track active reports, inspect AI-assisted matches, and coordinate
            verified item returns.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            href="/report/found"
            className="inline-flex items-center justify-center min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-sm font-medium text-[#1F1E1B] hover:bg-[#F5F1E8] transition-colors"
          >
            Report found item
          </Link>
          <Link
            href="/report/lost"
            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-4 text-sm font-medium text-white hover:bg-[#1E332A] transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>Report lost item</span>
          </Link>
        </div>
      </header>

      {/* Summary Cards */}
      <section
        aria-label="Account summary"
        className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-stretch"
      >
        <article className="rounded-[8px] border border-[#E4DFD3] bg-white p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#5C5850]">
              My posts
            </span>
            <Search className="h-4 w-4 text-[#78736A]" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif text-[34px] leading-none font-medium text-[#1F1E1B] tabular-nums">
              {myReports.length}
            </span>
            <span className="text-xs text-[#5C5850] tabular-nums">
              {myReports.filter((r) => r.status === "active").length} active
            </span>
          </div>
        </article>

        <article className="rounded-[8px] border border-[#E4DFD3] bg-white p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#5C5850]">
              Potential matches
            </span>
            <GitCompareArrows className="h-4 w-4 text-[#B85D43]" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif text-[34px] leading-none font-medium text-[#1F1E1B] tabular-nums">
              {matches.length}
            </span>
            <span className="text-xs text-[#7D3926] tabular-nums">
              {highConfidenceCount} high-confidence
            </span>
          </div>
        </article>

        <article className="rounded-[8px] border border-[#E4DFD3] bg-white p-5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[13px] font-medium text-[#5C5850]">
              Verified &amp; returned
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#2D6A4F]" />
          </div>
          <div className="flex items-baseline gap-2.5">
            <span className="font-serif text-[34px] leading-none font-medium text-[#1F1E1B] tabular-nums">
              {verifiedOrRecoveredCount}
            </span>
            <span className="text-xs text-[#5C5850]">
              Human-confirmed cases
            </span>
          </div>
        </article>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-[6px] border border-[#A63D2D]/30 bg-[#FAE8E4] p-4 text-sm text-[#7A281C]"
        >
          {error}
        </div>
      )}
      {scanNotice && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[6px] border border-[#E4DFD3] bg-[#FDF3D7] p-4 text-sm text-[#6B4700]"
        >
          {scanNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          {/* Clean Tabs */}
          <div
            role="tablist"
            aria-label="Dashboard sections"
            className="flex flex-wrap gap-2 border-b border-[#E4DFD3] pb-3"
          >
            {[
              {
                id: "matches" as const,
                label: "Matches",
                count: matches.length,
                icon: Sparkles,
              },
              {
                id: "reports" as const,
                label: "My posts",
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
                  id={`dashboard-tab-${item.id}`}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  aria-controls="dashboard-panel"
                  onClick={() => selectTab(item.id)}
                  className={`inline-flex items-center gap-2 min-h-[44px] rounded-[6px] px-4 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[#2D4A3E] text-white"
                      : "bg-white border border-[#E4DFD3] text-[#5C5850] hover:bg-[#F5F1E8] hover:text-[#1F1E1B]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-mono tabular-nums ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-[#F5F1E8] text-[#1F1E1B]"
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            id="dashboard-panel"
            role="tabpanel"
            aria-labelledby={`dashboard-tab-${tab}`}
          >

          {loading ? (
            <div className="space-y-4">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="h-44 rounded-[10px] border border-[#E4DFD3] bg-white animate-pulse"
                />
              ))}
            </div>
          ) : tab === "matches" ? (
            matches.length === 0 ? (
              <div className="rounded-[10px] border border-[#E4DFD3] bg-white p-10 text-center space-y-3">
                <p className="font-serif text-xl font-medium text-[#1F1E1B]">
                  No matches yet
                </p>
                <p className="text-sm text-[#5C5850] max-w-md mx-auto">
                  Report a lost or found item, or browse existing items and
                  select <strong>This is mine</strong>.
                </p>
                <Link
                  href="/explore"
                  className="inline-flex items-center min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-5 text-xs font-medium text-white hover:bg-[#1E332A]"
                >
                  Browse items
                </Link>
              </div>
            ) : (
              <div className="space-y-4">
                {matches.map((match) => {
                  const lost = reportById.get(match.lostReportId);
                  const found = reportById.get(match.foundReportId);
                  const isFinder = match.foundOwnerId === user.uid;
                  const statusInfo = getFriendlyStatus(match, isFinder);
                  const StatusIcon = statusInfo.icon;
                  const pct = Math.round(match.confidenceScore * 100);
                  const thumbUrl = found?.imageUrl || lost?.imageUrl || null;
                  const title =
                    found?.title || lost?.title || "Matched item";

                  return (
                    <article
                      key={match.id}
                      className="rounded-[10px] border border-[#E4DFD3] bg-white p-5 space-y-4"
                    >
                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                        <div className="md:col-span-4">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={title}
                              loading="lazy"
                              decoding="async"
                              className="w-full h-36 object-cover rounded-[6px] border border-[#E4DFD3]"
                            />
                          ) : (
                            <div className="w-full h-36 rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] flex flex-col items-center justify-center text-[#5C5850] gap-1">
                              <Tag className="h-5 w-5 opacity-70" />
                              <span className="text-[11px] font-mono">
                                {match.casePairCode}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="md:col-span-5 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${statusInfo.cls}`}
                            >
                              {StatusIcon && (
                                <StatusIcon className="h-3.5 w-3.5" />
                              )}
                              <span>{statusInfo.label}</span>
                            </span>
                            <span className="font-mono text-xs text-[#5C5850] tabular-nums">
                              {pct}% · {match.casePairCode}
                            </span>
                          </div>

                          <h3 className="font-serif text-xl font-medium text-[#1F1E1B]">
                            {title}
                          </h3>
                          <p className="text-xs text-[#5C5850]">
                            {isFinder
                              ? "You logged the found item"
                              : "You are claiming this item"}{" "}
                            ·{" "}
                            {found?.locationArea || lost?.locationArea || ""}
                          </p>
                        </div>

                        <div className="md:col-span-3 flex md:justify-end">
                          <Link
                            href={`/matches/${match.id}`}
                            className="w-full md:w-auto min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#2D4A3E] px-4 text-xs font-medium text-white hover:bg-[#1E332A] transition-colors"
                          >
                            <span>{statusInfo.cta}</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>

                      <ConfidenceMeter
                        confidenceScore={match.confidenceScore}
                        subScores={match.subScores}
                        matchingMode={match.matchingMode}
                        explanation={match.explanation}
                      />
                    </article>
                  );
                })}
              </div>
            )
          ) : tab === "reports" ? (
            myReports.length === 0 ? (
              <div className="rounded-[10px] border border-[#E4DFD3] bg-white p-10 text-center space-y-3">
                <p className="font-serif text-xl font-medium text-[#1F1E1B]">
                  You haven&apos;t posted any items yet.
                </p>
                <div className="flex flex-wrap justify-center gap-3 pt-1">
                  <Link
                    href="/report/lost"
                    className="inline-flex items-center min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-4 text-xs font-medium text-white hover:bg-[#1E332A]"
                  >
                    Report lost item
                  </Link>
                  <Link
                    href="/report/found"
                    className="inline-flex items-center min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-4 text-xs font-medium text-[#1F1E1B] hover:bg-[#F5F1E8]"
                  >
                    Report found item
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
                          className="w-full min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] px-3 text-xs font-medium text-[#1F1E1B] hover:bg-[#EDE7DC] cursor-pointer disabled:opacity-60"
                        >
                          {scanningReportId === r.id ? (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2D4A3E]" />
                              <span>Checking for matches...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="h-3.5 w-3.5 text-[#2D4A3E]" />
                              <span>Check for matches</span>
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
            <div className="rounded-[10px] border border-[#E4DFD3] bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-xl font-medium text-[#1F1E1B]">
                  Alerts
                </h2>
                {unreadNotifs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="inline-flex items-center gap-1 min-h-[36px] text-xs font-medium text-[#7D3926] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    <span>Mark all read</span>
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="text-sm text-[#5C5850] py-6 text-center">
                  No alerts yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E4DFD3]">
                  {notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`py-3.5 flex items-start justify-between gap-3 ${
                        n.read ? "opacity-75" : ""
                      }`}
                    >
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          {!n.read && (
                            <span className="h-2 w-2 rounded-full bg-[#B85D43] shrink-0" />
                          )}
                          <p className="text-sm font-medium text-[#1F1E1B]">
                            {n.title}
                          </p>
                        </div>
                        <p className="text-xs text-[#5C5850]">{n.body}</p>
                      </div>
                      {n.relatedMatchId && (
                        <Link
                          href={`/matches/${n.relatedMatchId}`}
                          className="shrink-0 inline-flex items-center min-h-[36px] rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] px-3 text-xs font-medium text-[#1F1E1B] hover:bg-[#EDE7DC]"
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
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 space-y-5">
          {tab !== "notifications" && (
            <div className="rounded-[10px] border border-[#E4DFD3] bg-white overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E4DFD3] flex items-center justify-between">
                <h2 className="font-serif text-lg font-medium text-[#1F1E1B]">
                  Recent activity
                </h2>
                {unreadNotifs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleMarkAllRead()}
                    className="text-xs font-medium text-[#7D3926] hover:underline cursor-pointer"
                  >
                    Clear unread
                  </button>
                )}
              </div>

              {notifications.length === 0 ? (
                <p className="p-5 text-xs text-[#5C5850]">No activity yet.</p>
              ) : (
                <div className="divide-y divide-[#E4DFD3]">
                  {notifications.slice(0, 4).map((n) => (
                    <div key={n.id} className="p-4 space-y-1">
                      <div className="flex items-center gap-2">
                        {!n.read && (
                          <span className="h-2 w-2 rounded-full bg-[#B85D43] shrink-0" />
                        )}
                        <p className="text-xs font-medium text-[#1F1E1B]">
                          {n.title}
                        </p>
                      </div>
                      <p className="text-[11px] text-[#5C5850] line-clamp-2">
                        {n.body}
                      </p>
                      {n.relatedMatchId && (
                        <Link
                          href={`/matches/${n.relatedMatchId}`}
                          className="inline-block text-[11px] font-medium text-[#7D3926] hover:underline pt-0.5"
                        >
                          Open →
                        </Link>
                      )}
                    </div>
                  ))}
                  {notifications.length > 4 && (
                    <button
                      type="button"
                      onClick={() => selectTab("notifications")}
                      className="w-full py-3 text-center text-xs font-medium text-[#7D3926] hover:bg-[#FAF8F4] cursor-pointer"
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
        <div className="max-w-6xl mx-auto px-4 py-16 flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#2D4A3E]" />
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}

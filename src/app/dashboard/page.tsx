"use client";

/**
 * @module app/dashboard/page
 * User dashboard displaying role status (including explicit Demo Owner/Finder context),
 * KPI counters, interactive matches, user posts with rescan support, and activity alerts.
 */
import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Bell, FileText, Loader2, Plus, Sparkles } from "lucide-react";
import { useAuth, type ActiveUser } from "@/components/layout/AuthProvider";
import { CaseCard } from "@/components/report/CaseCard";
import { SampleCaseSeeder } from "@/components/report/SampleCaseSeeder";
import { DashboardStats } from "@/components/dashboard/DashboardStats";
import { MatchListCard } from "@/components/dashboard/MatchListCard";
import { NotificationsPanel } from "@/components/dashboard/NotificationsPanel";
import { MATCHING_THRESHOLDS } from "@/config/matching";
import {
  getUserDashboardData,
  markNotificationsRead,
  runMatchScanForReport,
} from "@/services/data-client";
import type { ItemReport, MatchRecord, NotificationItem } from "@/types";
import { compareReportsByLatestListing } from "@/utils/validation";

type DashTab = "matches" | "reports" | "notifications";

function formatGreetingName(user: ActiveUser): string {
  if (user.isDemo) {
    return user.demoPersona === "finder"
      ? "Maya (Finder mode)"
      : "Alex (Owner mode)";
  }
  return user.displayName.split(" ")[0] || user.displayName;
}

function DashboardContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    user,
    loading: authLoading,
    demoWorkspaceEnabled,
    switchingPersona,
    enterDemoPersona,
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
      setUnreadNotificationsCount(data.notifications.filter((n) => !n.read).length);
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
    () =>
      reports
        .filter((r) => r.ownerId === user?.uid)
        .sort(compareReportsByLatestListing),
    [reports, user?.uid]
  );

  const unreadNotifs = useMemo(
    () => notifications.filter((n) => !n.read),
    [notifications]
  );

  const highConfidenceCount = useMemo(
    () =>
      matches.filter((m) => m.confidenceScore >= MATCHING_THRESHOLDS.highConfidence)
        .length,
    [matches]
  );

  const verifiedOrRecoveredCount = useMemo(
    () =>
      matches.filter((m) => m.status === "verified" || m.status === "recovered")
        .length,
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

  const TAB_ORDER: DashTab[] = ["matches", "reports", "notifications"];

  function handleTabKeyDown(e: React.KeyboardEvent, current: DashTab) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const idx = TAB_ORDER.indexOf(current);
    const nextIdx =
      e.key === "ArrowRight"
        ? (idx + 1) % TAB_ORDER.length
        : (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    const nextTab = TAB_ORDER[nextIdx];
    selectTab(nextTab);
    document.getElementById(`dashboard-tab-${nextTab}`)?.focus();
  }

  if (authLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-label="Loading dashboard workspace"
        className="w-full px-4 py-16 flex items-center justify-center gap-2 text-sm text-[var(--ofi-stone)]"
      >
        <Loader2
          className="h-6 w-6 animate-spin text-[var(--ofi-primary-ink)]"
          aria-hidden="true"
        />
        <span>Loading workspace...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-medium text-[var(--ofi-ink)]">
          Sign in to view your dashboard
        </h1>
        <p className="text-sm text-[var(--ofi-stone)]">
          Track your lost and found reports, inspect AI matches, and coordinate
          verified returns.
        </p>
        <Link href="/auth" className="ofi-btn-primary">
          Sign in or try demo
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 space-y-8">
      <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[var(--ofi-ink)]">
            Welcome back, {formatGreetingName(user)}
          </h1>
          <p className="text-sm text-[var(--ofi-stone)] max-w-prose">
            Track active reports, inspect AI-assisted matches, and coordinate
            verified item returns.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {demoWorkspaceEnabled && user.isDemo && (
            <button
              type="button"
              disabled={switchingPersona !== null}
              onClick={() =>
                void enterDemoPersona(
                  user.demoPersona === "finder" ? "seeker" : "finder"
                )
              }
              className="ofi-btn-secondary bg-[var(--ofi-oat-low)] text-xs"
            >
              {switchingPersona !== null && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {user.demoPersona === "finder"
                  ? "Switch to Owner (Alex)"
                  : "Switch to Finder (Maya)"}
              </span>
            </button>
          )}
          <Link href="/report/found" className="ofi-btn-secondary px-4">
            Report found item
          </Link>
          <Link href="/report/lost" className="ofi-btn-primary px-4">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Report lost item</span>
          </Link>
        </div>
      </header>

      <DashboardStats
        totalReports={myReports.length}
        activeReports={myReports.filter((r) => r.status === "active").length}
        totalMatches={matches.length}
        highConfidenceCount={highConfidenceCount}
        verifiedOrRecoveredCount={verifiedOrRecoveredCount}
      />

      {error && (
        <div role="alert" className="ofi-alert-error">
          {error}
        </div>
      )}
      {scanNotice && (
        <div role="status" aria-live="polite" className="ofi-alert-warning">
          {scanNotice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div
            role="tablist"
            aria-label="Dashboard sections"
            className="flex flex-wrap gap-2 border-b border-[var(--ofi-border)] pb-3"
          >
            {[
              { id: "matches" as const, label: "Matches", count: matches.length, icon: Sparkles },
              { id: "reports" as const, label: "My posts", count: myReports.length, icon: FileText },
              { id: "notifications" as const, label: "Alerts", count: unreadNotifs.length, icon: Bell },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  id={`dashboard-tab-${item.id}`}
                  type="button"
                  role="tab"
                  tabIndex={active ? 0 : -1}
                  aria-selected={active}
                  aria-controls="dashboard-panel"
                  onClick={() => selectTab(item.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, item.id)}
                  className={`inline-flex items-center gap-2 min-h-[44px] rounded-[6px] px-4 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[var(--ofi-primary)] text-white"
                      : "bg-[var(--ofi-surface)] border border-[var(--ofi-border)] text-[var(--ofi-stone)] hover:bg-[var(--ofi-oat-low)] hover:text-[var(--ofi-ink)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.label}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-mono tabular-nums ${
                      active
                        ? "bg-[var(--ofi-primary-hover)] text-white"
                        : "bg-[var(--ofi-oat-low)] text-[var(--ofi-ink)]"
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
            <h2 className="sr-only">
              {tab === "matches"
                ? "Potential matches"
                : tab === "reports"
                  ? "My posted reports"
                  : "Activity alerts"}
            </h2>

            {loading ? (
              <div
                role="status"
                aria-busy="true"
                aria-label="Loading dashboard activity"
                className="space-y-4"
              >
                {[1, 2].map((n) => (
                  <div key={n} className="h-44 ofi-card animate-pulse" />
                ))}
              </div>
            ) : tab === "matches" ? (
              matches.length === 0 ? (
                <div className="ofi-card p-10 text-center space-y-3">
                  <p className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
                    No matches yet
                  </p>
                  <p className="text-sm text-[var(--ofi-stone)] max-w-md mx-auto">
                    Report a lost or found item, or browse existing items and
                    select <strong>This is mine</strong>.
                  </p>
                  <Link href="/explore" className="ofi-btn-primary text-xs">
                    Browse items
                  </Link>
                </div>
              ) : (
                <ul className="space-y-4 list-none m-0 p-0">
                  {matches.map((match) => (
                    <li key={match.id}>
                      <MatchListCard
                        match={match}
                        lostReport={reportById.get(match.lostReportId)}
                        foundReport={reportById.get(match.foundReportId)}
                        isFinder={match.foundOwnerId === user.uid}
                      />
                    </li>
                  ))}
                </ul>
              )
            ) : tab === "reports" ? (
              myReports.length === 0 ? (
                <div className="ofi-card p-10 text-center space-y-3">
                  <p className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
                    You haven&apos;t posted any items yet.
                  </p>
                  <div className="flex flex-wrap justify-center gap-3 pt-1">
                    <Link href="/report/lost" className="ofi-btn-primary text-xs px-4">
                      Report lost item
                    </Link>
                    <Link href="/report/found" className="ofi-btn-secondary text-xs px-4">
                      Report found item
                    </Link>
                  </div>
                </div>
              ) : (
                <ul className="grid grid-cols-1 md:grid-cols-2 gap-4 list-none m-0 p-0">
                  {myReports.map((r) => (
                    <li key={r.id} className="min-w-0">
                      <CaseCard
                        report={r}
                        actionSlot={
                          r.status !== "recovered" ? (
                            <button
                              type="button"
                              disabled={scanningReportId === r.id}
                              onClick={() => void handleRescanReport(r)}
                              className="w-full ofi-btn-secondary bg-[var(--ofi-oat-low)] text-xs px-3"
                            >
                              {scanningReportId === r.id ? (
                                <>
                                  <Loader2
                                    className="h-3.5 w-3.5 animate-spin text-[var(--ofi-primary-ink)]"
                                    aria-hidden="true"
                                  />
                                  <span>Checking for matches...</span>
                                </>
                              ) : (
                                <>
                                  <Sparkles
                                    className="h-3.5 w-3.5 text-[var(--ofi-primary-ink)]"
                                    aria-hidden="true"
                                  />
                                  <span>Check for matches</span>
                                </>
                              )}
                            </button>
                          ) : undefined
                        }
                      />
                    </li>
                  ))}
                </ul>
              )
            ) : (
              <NotificationsPanel
                notifications={notifications}
                unreadCount={unreadNotifs.length}
                variant="tab"
                onMarkAllRead={handleMarkAllRead}
              />
            )}
          </div>
        </div>

        <aside aria-label="Activity sidebar" className="lg:col-span-4 space-y-5">
          {tab !== "notifications" && (
            <NotificationsPanel
              notifications={notifications}
              unreadCount={unreadNotifs.length}
              variant="sidebar"
              onMarkAllRead={handleMarkAllRead}
              onViewAll={() => selectTab("notifications")}
            />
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
      <DashboardContent />
    </Suspense>
  );
}

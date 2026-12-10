"use client";

/**
 * @module components/dashboard/NotificationsPanel
 * Renders both the full Alerts tab list and the compact sidebar preview drawer.
 */
import React from "react";
import Link from "next/link";
import { CheckCheck } from "lucide-react";
import { PAGINATION } from "@/config/limits";
import type { NotificationItem } from "@/types";

interface NotificationsPanelProps {
  notifications: NotificationItem[];
  unreadCount: number;
  variant: "tab" | "sidebar";
  onMarkAllRead: () => Promise<void>;
  onViewAll?: () => void;
}

export function NotificationsPanel({
  notifications,
  unreadCount,
  variant,
  onMarkAllRead,
  onViewAll,
}: NotificationsPanelProps) {
  if (variant === "tab") {
    return (
      <div className="ofi-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
            Alerts
          </h3>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void onMarkAllRead()}
              className="inline-flex items-center gap-1 min-h-[36px] text-xs font-medium text-[var(--ofi-secondary-ink)] hover:underline cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <p className="text-sm text-[var(--ofi-stone)] py-6 text-center">
            No alerts yet.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--ofi-border)] list-none m-0 p-0">
            {notifications.map((n) => (
              <li
                key={n.id}
                className={`py-3.5 flex items-start justify-between gap-3 ${
                  n.read ? "opacity-80" : ""
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    {!n.read && (
                      <>
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 rounded-full bg-[var(--ofi-secondary)] shrink-0"
                        />
                        <span className="sr-only">Unread alert: </span>
                      </>
                    )}
                    <p className="text-sm font-medium text-[var(--ofi-ink)]">
                      {n.title}
                    </p>
                  </div>
                  <p className="text-xs text-[var(--ofi-stone)]">{n.body}</p>
                </div>
                {n.relatedMatchId && (
                  <Link
                    href={`/matches/${n.relatedMatchId}`}
                    className="shrink-0 ofi-btn-secondary min-h-[36px] bg-[var(--ofi-oat-low)] px-3 text-xs"
                  >
                    Open
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <section aria-labelledby="sidebar-alerts-heading" className="ofi-card overflow-hidden">
      <div className="px-5 py-4 border-b border-[var(--ofi-border)] flex items-center justify-between">
        <h2
          id="sidebar-alerts-heading"
          className="font-serif text-lg font-medium text-[var(--ofi-ink)]"
        >
          Recent activity
        </h2>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => void onMarkAllRead()}
            className="text-xs font-medium text-[var(--ofi-secondary-ink)] hover:underline cursor-pointer"
          >
            Clear unread
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <p className="p-5 text-xs text-[var(--ofi-stone)]">No activity yet.</p>
      ) : (
        <ul className="divide-y divide-[var(--ofi-border)] list-none m-0 p-0">
          {notifications
            .slice(0, PAGINATION.dashboardNotificationPreview)
            .map((n) => (
              <li key={n.id} className="p-4 space-y-1">
                <div className="flex items-center gap-2">
                  {!n.read && (
                    <>
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 rounded-full bg-[var(--ofi-secondary)] shrink-0"
                      />
                      <span className="sr-only">Unread alert: </span>
                    </>
                  )}
                  <p className="text-xs font-medium text-[var(--ofi-ink)]">
                    {n.title}
                  </p>
                </div>
                <p className="text-[11px] text-[var(--ofi-stone)] line-clamp-2">
                  {n.body}
                </p>
                {n.relatedMatchId && (
                  <Link
                    href={`/matches/${n.relatedMatchId}`}
                    className="inline-block text-[11px] font-medium text-[var(--ofi-secondary-ink)] hover:underline pt-0.5"
                  >
                    Open →
                  </Link>
                )}
              </li>
            ))}
          {notifications.length > PAGINATION.dashboardNotificationPreview && onViewAll && (
            <li>
              <button
                type="button"
                onClick={onViewAll}
                className="w-full py-3 text-center text-xs font-medium text-[var(--ofi-secondary-ink)] hover:bg-[var(--ofi-bg)] cursor-pointer"
              >
                View all {notifications.length} alerts →
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

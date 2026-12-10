"use client";

/**
 * @module components/Navbar
 * Persistent navigation header with active route state, accessible alerts link,
 * one-click Owner/Finder demo role switcher, and Light/Dark theme toggle.
 */
import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Loader2,
  Menu,
  Moon,
  Sun,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { BrandLogo } from "@/components/layout/BrandLogo";
import { useTheme } from "@/components/layout/ThemeProvider";
import type { DemoPersona } from "@/config/demo";

const NAV_ITEMS = [
  { href: "/", label: "Overview", match: (p: string) => p === "/" },
  { href: "/explore", label: "Browse", match: (p: string) => p === "/explore" },
  {
    href: "/report/lost",
    label: "Report item",
    match: (p: string) => p.startsWith("/report"),
  },
  {
    href: "/dashboard",
    label: "Dashboard",
    match: (p: string) => p.startsWith("/dashboard") || p.startsWith("/matches"),
  },
  {
    href: "/tutorial",
    label: "Tutorial",
    match: (p: string) => p.startsWith("/tutorial"),
  },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const {
    user,
    demoWorkspaceEnabled,
    switchingPersona,
    switchError,
    clearSwitchError,
    unreadNotifications,
    enterDemoPersona,
    signOut,
  } = useAuth();
  const { theme, mounted, toggleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const menuBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMobileOpen(false);
        menuBtnRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  async function handleQuickSwitch(persona: DemoPersona) {
    try {
      await enterDemoPersona(persona);
    } catch {
      // switchError state inside AuthProvider renders visible alert feedback
    }
  }

  const showRoleSwitcher = demoWorkspaceEnabled && (!user || user.isDemo);
  const isDark = mounted && theme === "dark";
  const themeLabel = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <header className="sticky top-0 z-40 bg-[var(--ofi-bg)]/95 backdrop-blur-sm border-b border-[var(--ofi-border)]">
      <div className="w-full h-20 px-4 sm:px-6 lg:px-10 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center min-h-[44px] rounded-[6px] shrink-0"
        >
          <BrandLogo />
        </Link>

        {/* Quiet Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6"
        >
          {NAV_ITEMS.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center min-h-[44px] text-sm font-medium transition-colors border-b-2 ${
                  active
                    ? "border-[var(--ofi-primary)] text-[var(--ofi-ink)]"
                    : "border-transparent text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Desktop Controls */}
        <div className="hidden md:flex items-center gap-2.5">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={themeLabel}
            aria-pressed={isDark}
            title={themeLabel}
            className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] text-[var(--ofi-stone)] hover:bg-[var(--ofi-oat-low)] hover:text-[var(--ofi-ink)] cursor-pointer"
          >
            {isDark ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {user && (
            <Link
              href="/dashboard?tab=notifications"
              aria-label="View alerts"
              className="relative inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] text-[var(--ofi-stone)] hover:bg-[var(--ofi-oat-low)] hover:text-[var(--ofi-ink)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-[var(--ofi-secondary)] text-[11px] font-mono font-medium text-white tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          )}

          {showRoleSwitcher && (
            <div
              role="group"
              aria-label="Demo account switcher: Owner (lost) or Finder (found)"
              className="inline-flex items-center rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-1 text-xs"
            >
              {(
                [
                  {
                    id: "seeker",
                    label: "Owner",
                    hint: "Switch to Demo Owner account (Alex) — for reporting or claiming lost items",
                  },
                  {
                    id: "finder",
                    label: "Finder",
                    hint: "Switch to Demo Finder account (Maya) — for posting found items and approving owners",
                  },
                ] as const
              ).map((roleOption) => {
                const isActive = Boolean(
                  user?.isDemo && user.demoPersona === roleOption.id
                );
                const isSwitchingThis = switchingPersona === roleOption.id;
                return (
                  <button
                    key={roleOption.id}
                    type="button"
                    disabled={switchingPersona !== null}
                    aria-pressed={isActive}
                    aria-label={roleOption.hint}
                    title={roleOption.hint}
                    onClick={() => void handleQuickSwitch(roleOption.id)}
                    className={`min-h-[34px] px-3 rounded-[4px] font-medium inline-flex items-center gap-1.5 transition-none cursor-pointer disabled:cursor-wait ${
                      isActive
                        ? "bg-[var(--ofi-primary)] text-white"
                        : "text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
                    }`}
                  >
                    {isSwitchingThis && (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    )}
                    <span>{roleOption.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 min-h-[44px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-3 text-xs font-medium text-[var(--ofi-ink)]">
                <UserCheck
                  className="h-3.5 w-3.5 text-[var(--ofi-success)] shrink-0"
                  aria-hidden="true"
                />
                <span className="max-w-[150px] truncate">{user.displayName}</span>
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="min-h-[44px] px-3 rounded-[6px] text-xs font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-error-ink)] hover:bg-[var(--ofi-surface)] border border-transparent hover:border-[var(--ofi-border)] cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link href="/auth" className="ofi-btn-primary">
              Sign in
            </Link>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={themeLabel}
            aria-pressed={isDark}
            className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] text-[var(--ofi-ink)] hover:bg-[var(--ofi-oat-low)]"
          >
            {isDark ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {user && (
            <Link
              href="/dashboard?tab=notifications"
              aria-label="Alerts"
              className="relative inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] text-[var(--ofi-ink)]"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-[var(--ofi-secondary)] text-[10px] font-mono font-medium text-white tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          )}

          <button
            ref={menuBtnRef}
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] text-[var(--ofi-ink)] hover:bg-[var(--ofi-oat-low)]"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Visible Role-Switch Error Banner */}
      {switchError && (
        <div
          role="alert"
          className="w-full px-4 sm:px-6 lg:px-10 py-2 bg-[var(--ofi-error-container)] border-t border-[var(--ofi-border)] text-xs text-[var(--ofi-error-ink)] flex items-center justify-between gap-2"
        >
          <span>Role switch failed: {switchError}</span>
          <button
            type="button"
            onClick={clearSwitchError}
            aria-label="Dismiss role switch error"
            className="underline font-medium cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div
          id="mobile-nav-menu"
          className="md:hidden border-t border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-4 py-3 space-y-2"
        >
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {NAV_ITEMS.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center min-h-[44px] px-3 rounded-[6px] text-sm font-medium ${
                    active
                      ? "bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)]"
                      : "text-[var(--ofi-stone)] hover:bg-[var(--ofi-oat-low)] hover:text-[var(--ofi-ink)]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {showRoleSwitcher && (
            <div className="pt-2 border-t border-[var(--ofi-border)] flex flex-wrap items-center gap-2">
              <span className="text-xs text-[var(--ofi-stone)] w-full">
                Switch demo account:
              </span>
              <button
                type="button"
                disabled={switchingPersona !== null}
                aria-pressed={Boolean(user?.isDemo && user.demoPersona === "seeker")}
                onClick={() => {
                  void handleQuickSwitch("seeker");
                  setMobileOpen(false);
                }}
                className={`flex-1 min-h-[44px] rounded-[6px] border border-[var(--ofi-border)] px-3 text-xs font-medium transition-none disabled:cursor-wait ${
                  user?.isDemo && user.demoPersona === "seeker"
                    ? "bg-[var(--ofi-primary)] text-white"
                    : "bg-[var(--ofi-oat-low)] text-[var(--ofi-ink)]"
                }`}
              >
                Owner (Alex)
              </button>
              <button
                type="button"
                disabled={switchingPersona !== null}
                aria-pressed={Boolean(user?.isDemo && user.demoPersona === "finder")}
                onClick={() => {
                  void handleQuickSwitch("finder");
                  setMobileOpen(false);
                }}
                className={`flex-1 min-h-[44px] rounded-[6px] border border-[var(--ofi-border)] px-3 text-xs font-medium transition-none disabled:cursor-wait ${
                  user?.isDemo && user.demoPersona === "finder"
                    ? "bg-[var(--ofi-primary)] text-white"
                    : "bg-[var(--ofi-oat-low)] text-[var(--ofi-ink)]"
                }`}
              >
                Finder (Maya)
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-[var(--ofi-border)] flex items-center justify-between min-h-[44px]">
            {user ? (
              <>
                <span className="text-xs font-medium text-[var(--ofi-ink)] truncate">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOut();
                    setMobileOpen(false);
                  }}
                  className="text-xs font-medium text-[var(--ofi-error-ink)]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="w-full ofi-btn-primary"
              >
                Sign in or try demo
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

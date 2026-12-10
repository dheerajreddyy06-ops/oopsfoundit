"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu, UserCheck, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export function Navbar() {
  const pathname = usePathname();
  const {
    user,
    demoWorkspaceEnabled,
    unreadNotifications,
    enterDemoPersona,
    signOut,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const navItems = [
    { href: "/", label: "Overview", match: (p: string) => p === "/" },
    {
      href: "/explore",
      label: "Browse",
      match: (p: string) => p === "/explore",
    },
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
  ];

  async function handleQuickSwitch(persona: "seeker" | "finder") {
    setSwitching(true);
    try {
      await enterDemoPersona(persona);
    } finally {
      setSwitching(false);
    }
  }

  return (
    <header className="sticky top-0 z-40 h-20 bg-[#FAF8F4]/95 backdrop-blur-sm border-b border-[#E4DFD3]">
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 min-h-[44px] rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2D4A3E] shrink-0"
        >
          <span
            className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[#2D4A3E] text-white"
            aria-hidden="true"
          >
            <svg
              className="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="8" />
              <circle cx="12" cy="12" r="2.5" />
            </svg>
          </span>
          <span className="font-serif text-2xl font-medium tracking-tight text-[#1F1E1B]">
            Reclaim
          </span>
        </Link>

        {/* Quiet Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6"
        >
          {navItems.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center min-h-[44px] text-sm font-medium transition-colors border-b-2 ${
                  active
                    ? "border-[#2D4A3E] text-[#1F1E1B]"
                    : "border-transparent text-[#5C5850] hover:text-[#1F1E1B]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Utilities */}
        <div className="hidden md:flex items-center gap-2.5">
          {user && (
            <Link
              href="/dashboard?tab=notifications"
              aria-label="View alerts"
              className="relative inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white text-[#5C5850] hover:bg-[#F5F1E8] hover:text-[#1F1E1B] transition-colors"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-[#B85D43] text-[11px] font-mono font-medium text-white tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          )}

          {demoWorkspaceEnabled && user?.isDemo && (
            <div className="inline-flex items-center rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] p-1 text-xs">
              <button
                type="button"
                disabled={switching}
                onClick={() => void handleQuickSwitch("seeker")}
                className={`min-h-[34px] px-3 rounded-[4px] font-medium transition-colors cursor-pointer ${
                  user.demoPersona === "seeker"
                    ? "bg-[#2D4A3E] text-white"
                    : "text-[#5C5850] hover:text-[#1F1E1B]"
                }`}
              >
                Owner
              </button>
              <button
                type="button"
                disabled={switching}
                onClick={() => void handleQuickSwitch("finder")}
                className={`min-h-[34px] px-3 rounded-[4px] font-medium transition-colors cursor-pointer ${
                  user.demoPersona === "finder"
                    ? "bg-[#2D4A3E] text-white"
                    : "text-[#5C5850] hover:text-[#1F1E1B]"
                }`}
              >
                Finder
              </button>
            </div>
          )}

          {user ? (
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white px-3 text-xs font-medium text-[#1F1E1B]">
                <UserCheck className="h-3.5 w-3.5 text-[#2D6A4F]" />
                <span className="max-w-[130px] truncate">{user.displayName}</span>
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="min-h-[44px] px-3 rounded-[6px] text-xs font-medium text-[#5C5850] hover:text-[#A63D2D] hover:bg-white border border-transparent hover:border-[#E4DFD3] transition-colors cursor-pointer"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="inline-flex items-center justify-center min-h-[44px] px-4 rounded-[6px] bg-[#2D4A3E] text-sm font-medium text-white hover:bg-[#1E332A] transition-colors"
            >
              Sign in
            </Link>
          )}
        </div>

        {/* Mobile Controls */}
        <div className="flex md:hidden items-center gap-2">
          {user && (
            <Link
              href="/dashboard?tab=notifications"
              aria-label="Alerts"
              className="relative inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white text-[#1F1E1B]"
            >
              <Bell className="h-4 w-4" />
              {unreadNotifications > 0 && (
                <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-[#B85D43] text-[10px] font-mono font-medium text-white tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </Link>
          )}
          <button
            type="button"
            aria-label="Toggle navigation menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-[6px] border border-[#E4DFD3] bg-white text-[#1F1E1B] hover:bg-[#F5F1E8]"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-b border-[#E4DFD3] bg-white px-4 py-3 space-y-2">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = item.match(pathname);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center min-h-[44px] px-3 rounded-[6px] text-sm font-medium ${
                    active
                      ? "bg-[#E6EFEA] text-[#1E332A]"
                      : "text-[#5C5850] hover:bg-[#F5F1E8] hover:text-[#1F1E1B]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {demoWorkspaceEnabled && (
            <div className="pt-2 border-t border-[#E4DFD3] flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#5C5850] w-full">
                Demo workspace switch:
              </span>
              <button
                type="button"
                onClick={() => {
                  void handleQuickSwitch("seeker");
                  setMobileOpen(false);
                }}
                className="flex-1 min-h-[44px] rounded-[6px] border border-[#E4DFD3] bg-[#F5F1E8] px-3 text-xs font-medium text-[#1F1E1B]"
              >
                Switch to Owner
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleQuickSwitch("finder");
                  setMobileOpen(false);
                }}
                className="flex-1 min-h-[44px] rounded-[6px] bg-[#2D4A3E] px-3 text-xs font-medium text-white"
              >
                Switch to Finder
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-[#E4DFD3] flex items-center justify-between min-h-[44px]">
            {user ? (
              <>
                <span className="text-xs font-medium text-[#1F1E1B] truncate">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOut();
                    setMobileOpen(false);
                  }}
                  className="text-xs font-medium text-[#A63D2D]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center rounded-[6px] bg-[#2D4A3E] text-sm font-medium text-white"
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

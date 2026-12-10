"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Menu, UserCheck, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { BrandLogo } from "@/components/BrandLogo";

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
    <header className="sticky top-0 z-40 py-3 bg-[#050507]/85 backdrop-blur-md border-b border-white/10">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="glass-panel rounded-[14px] px-4 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center min-h-[44px] rounded-[6px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9BEFF] shrink-0"
          >
            <BrandLogo />
          </Link>

          {/* Smoked-Glass Desktop Navigation */}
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
                      ? "border-[#36D67E] text-white"
                      : "border-transparent text-[#B8B8BE] hover:text-white"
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
                className="relative inline-flex items-center justify-center w-[44px] h-[44px] rounded-[8px] border border-white/15 bg-[#0D0D11] text-[#B8B8BE] hover:border-white/30 hover:text-white transition-colors"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-[#C9BEFF] text-[11px] font-mono font-semibold text-[#050507] tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            )}

            {demoWorkspaceEnabled && user?.isDemo && (
              <div
                role="group"
                aria-label="Demo persona switcher"
                className="inline-flex items-center rounded-[8px] border border-white/15 bg-[#0D0D11] p-1 text-xs"
              >
                <button
                  type="button"
                  disabled={switching}
                  aria-pressed={user.demoPersona === "seeker"}
                  onClick={() => void handleQuickSwitch("seeker")}
                  className={`min-h-[34px] px-3 rounded-[6px] font-medium transition-colors cursor-pointer ${
                    user.demoPersona === "seeker"
                      ? "bg-[#36D67E] text-[#050507]"
                      : "text-[#B8B8BE] hover:text-white"
                  }`}
                >
                  Owner
                </button>
                <button
                  type="button"
                  disabled={switching}
                  aria-pressed={user.demoPersona === "finder"}
                  onClick={() => void handleQuickSwitch("finder")}
                  className={`min-h-[34px] px-3 rounded-[6px] font-medium transition-colors cursor-pointer ${
                    user.demoPersona === "finder"
                      ? "bg-[#36D67E] text-[#050507]"
                      : "text-[#B8B8BE] hover:text-white"
                  }`}
                >
                  Finder
                </button>
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 min-h-[44px] rounded-[8px] border border-white/15 bg-[#0D0D11] px-3 text-xs font-medium text-[#ECECF0]">
                  <UserCheck className="h-3.5 w-3.5 text-[#36D67E]" aria-hidden="true" />
                  <span className="max-w-[130px] truncate">{user.displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="min-h-[44px] px-3 rounded-[8px] text-xs font-medium text-[#B8B8BE] hover:text-[#FCA5A5] hover:bg-white/5 border border-transparent hover:border-white/15 transition-colors cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center justify-center min-h-[40px] px-4 rounded-[6px] bg-[#F4F4F6] text-sm font-medium text-[#050507] hover:bg-[#36D67E] transition-colors"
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
                className="relative inline-flex items-center justify-center w-[44px] h-[44px] rounded-[8px] border border-white/15 bg-[#0D0D11] text-[#ECECF0]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 inline-flex items-center justify-center min-w-5 h-5 px-1 rounded-full bg-[#C9BEFF] text-[10px] font-mono font-semibold text-[#050507] tabular-nums">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            )}
            <button
              type="button"
              aria-label="Toggle navigation menu"
              aria-expanded={mobileOpen}
              aria-controls="mobile-nav-menu"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="inline-flex items-center justify-center w-[44px] h-[44px] rounded-[8px] border border-white/15 bg-[#0D0D11] text-[#ECECF0] hover:bg-white/10"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div
          id="mobile-nav-menu"
          className="md:hidden mt-2 mx-4 glass-panel rounded-[12px] px-4 py-3 space-y-2"
        >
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
                      ? "bg-[#36D67E]/15 text-[#36D67E]"
                      : "text-[#B8B8BE] hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {demoWorkspaceEnabled && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#B8B8BE] w-full">
                Demo workspace switch:
              </span>
              <button
                type="button"
                onClick={() => {
                  void handleQuickSwitch("seeker");
                  setMobileOpen(false);
                }}
                className="flex-1 min-h-[44px] rounded-[6px] border border-white/15 bg-[#0D0D11] px-3 text-xs font-medium text-[#ECECF0]"
              >
                Switch to Owner
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleQuickSwitch("finder");
                  setMobileOpen(false);
                }}
                className="flex-1 min-h-[44px] rounded-[6px] bg-[#F4F4F6] px-3 text-xs font-medium text-[#050507] hover:bg-[#36D67E]"
              >
                Switch to Finder
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-white/10 flex items-center justify-between min-h-[44px]">
            {user ? (
              <>
                <span className="text-xs font-medium text-[#ECECF0] truncate">
                  {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOut();
                    setMobileOpen(false);
                  }}
                  className="text-xs font-medium text-[#FCA5A5]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="w-full min-h-[44px] inline-flex items-center justify-center rounded-[6px] bg-[#F4F4F6] text-sm font-medium text-[#050507] hover:bg-[#36D67E]"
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

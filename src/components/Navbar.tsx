"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Compass,
  FileSearch,
  LayoutDashboard,
  Menu,
  PlusCircle,
  Search,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export function Navbar() {
  const pathname = usePathname();
  const {
    user,
    isFirebaseMode,
    demoWorkspaceEnabled,
    unreadNotifications,
    enterDemoPersona,
    signOut,
  } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const navItems = [
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/report/lost", label: "Report Lost", icon: Search },
    { href: "/report/found", label: "Report Found", icon: PlusCircle },
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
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
    <header className="sticky top-0 z-40 border-b border-[#E7E2D8] bg-[#FAF8F5]/95 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F172A] text-[#FAF8F5] shadow-xs group-hover:bg-[#D97706] transition-colors">
              <FileSearch className="h-5 w-5" />
            </span>
            <div className="leading-tight">
              <span className="font-serif text-lg font-semibold tracking-tight text-[#0F172A] block">
                Lost &amp; Found Detective
              </span>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[#475569] hidden sm:block">
                {isFirebaseMode ? "Firebase Live" : "Local Sandbox Mode"}
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                    active
                      ? "bg-[#F3EFE6] text-[#0F172A] border border-[#E7E2D8]"
                      : "text-[#475569] hover:text-[#0F172A] hover:bg-[#F3EFE6]/60"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Controls */}
          <div className="hidden md:flex items-center gap-2.5">
            {user && (
              <Link
                href="/dashboard?tab=notifications"
                aria-label="View notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E2D8] bg-white text-[#0F172A] hover:bg-[#F3EFE6] transition-colors"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-5 min-w-5 px-1 items-center justify-center rounded-full bg-[#D97706] text-[11px] font-mono font-semibold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            )}

            {demoWorkspaceEnabled && user?.isDemo && (
              <div className="flex items-center rounded-lg border border-[#E7E2D8] bg-white p-0.5 text-xs">
                <button
                  type="button"
                  disabled={switching}
                  onClick={() => handleQuickSwitch("seeker")}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    user.demoPersona === "seeker"
                      ? "bg-[#D97706] text-white"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Demo Seeker
                </button>
                <button
                  type="button"
                  disabled={switching}
                  onClick={() => handleQuickSwitch("finder")}
                  className={`px-2.5 py-1.5 rounded-md font-medium transition-colors cursor-pointer ${
                    user.demoPersona === "finder"
                      ? "bg-[#0F172A] text-white"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Demo Finder
                </button>
              </div>
            )}

            {user ? (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#E7E2D8] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F172A]">
                  <UserCheck className="h-3.5 w-3.5 text-[#059669]" />
                  <span className="max-w-[140px] truncate">{user.displayName}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#475569] hover:text-[#DC2626] hover:bg-white border border-transparent hover:border-[#E7E2D8] transition-colors cursor-pointer"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                href="/auth"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#1E293B] transition-colors"
              >
                <ShieldCheck className="h-4 w-4 text-[#D97706]" />
                <span>Sign In / Demo</span>
              </Link>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex md:hidden items-center gap-2">
            {user && (
              <Link
                href="/dashboard?tab=notifications"
                aria-label="Notifications"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E2D8] bg-white text-[#0F172A]"
              >
                <Bell className="h-4 w-4" />
                {unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#D97706] text-[10px] font-mono font-bold text-white">
                    {unreadNotifications}
                  </span>
                )}
              </Link>
            )}
            <button
              type="button"
              aria-label="Toggle navigation menu"
              onClick={() => setMobileOpen((prev) => !prev)}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E7E2D8] bg-white text-[#0F172A]"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E7E2D8] bg-white px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium border ${
                    active
                      ? "bg-[#F3EFE6] border-[#D97706]/40 text-[#0F172A]"
                      : "bg-[#FAF8F5] border-[#E7E2D8] text-[#475569]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>

          {demoWorkspaceEnabled && (
            <div className="pt-2 border-t border-[#E7E2D8] flex flex-wrap items-center gap-2">
              <span className="text-xs font-mono text-[#475569] w-full">
                Demo Workspace Switcher:
              </span>
              <button
                type="button"
                onClick={() => {
                  void handleQuickSwitch("seeker");
                  setMobileOpen(false);
                }}
                className="flex-1 rounded-lg bg-[#D97706] px-3 py-2 text-xs font-semibold text-white"
              >
                Demo Seeker
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleQuickSwitch("finder");
                  setMobileOpen(false);
                }}
                className="flex-1 rounded-lg bg-[#0F172A] px-3 py-2 text-xs font-semibold text-white"
              >
                Demo Finder
              </button>
            </div>
          )}

          <div className="pt-2 border-t border-[#E7E2D8] flex items-center justify-between">
            {user ? (
              <>
                <span className="text-xs font-medium text-[#0F172A] truncate">
                  Signed in: {user.displayName}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    void signOut();
                    setMobileOpen(false);
                  }}
                  className="text-xs font-semibold text-[#DC2626]"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="w-full text-center rounded-lg bg-[#0F172A] py-2.5 text-sm font-medium text-white"
              >
                Sign In or Enter Demo Workspace
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}

"use client";

/**
 * @module components/layout/WelcomeTutorialModal
 * Concise first-visit quick-start dialog explaining self-testing and real usage
 * cleanly in two scannable points without overwhelming new visitors.
 */
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Lock, UserCheck, X } from "lucide-react";
import { TUTORIAL_STORAGE_KEY } from "@/components/tutorial/tutorialData";

export function WelcomeTutorialModal() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (pathname === "/tutorial") return;
    try {
      const seen = window.localStorage.getItem(TUTORIAL_STORAGE_KEY);
      if (!seen) {
        setOpen(true);
      }
    } catch {
      // Ignore storage failures
    }
  }, [pathname]);

  const dismiss = useCallback(() => {
    setOpen(false);
    try {
      window.localStorage.setItem(TUTORIAL_STORAGE_KEY, "1");
    } catch {
      // Ignore storage failures
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") dismiss();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dismiss, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tutorial-title"
        className="w-full max-w-lg rounded-[12px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] text-[var(--ofi-ink)] p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h2
              id="welcome-tutorial-title"
              className="font-serif text-2xl font-medium text-[var(--ofi-ink)] leading-snug"
            >
              Quick start
            </h2>
            <p className="text-xs text-[var(--ofi-stone)]">
              Post lost items, list found items with 2+ secret questions, and verify safely.
            </p>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close quick start"
            className="inline-flex items-center justify-center min-w-[40px] min-h-[40px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs sm:text-sm">
          <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-3.5 space-y-1">
            <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--ofi-primary-ink)] text-xs uppercase tracking-wider">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>1 · Testing both sides yourself</span>
            </p>
            <p className="text-[var(--ofi-stone)] leading-relaxed">
              Use <strong className="text-[var(--ofi-ink)]">Demo 1</strong> and{" "}
              <strong className="text-[var(--ofi-ink)]">Demo 2</strong> in the top bar
              to post as one person, respond with{" "}
              <strong className="text-[var(--ofi-ink)]">I found this</strong> or{" "}
              <strong className="text-[var(--ofi-ink)]">This is mine</strong> as the
              other, and confirm pickup in alerts.
            </p>
          </div>

          <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] p-3.5 space-y-1">
            <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--ofi-secondary-ink)] text-xs uppercase tracking-wider">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>2 · Real-world recovery</span>
            </p>
            <p className="text-[var(--ofi-stone)] leading-relaxed">
              Found items are protected by{" "}
              <strong className="text-[var(--ofi-ink)]">2+ encrypted questions</strong>.
              Approximate answers work, and pickup unlocks only after human approval.
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 pt-2 border-t border-[var(--ofi-border)]">
          <Link
            href="/tutorial"
            onClick={dismiss}
            className="text-xs font-medium text-[var(--ofi-secondary-ink)] hover:underline"
          >
            Full tutorial →
          </Link>
          <button
            type="button"
            onClick={dismiss}
            className="ofi-btn-primary text-xs px-5 inline-flex items-center gap-1.5"
          >
            <span>Get started</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

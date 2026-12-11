"use client";

/**
 * @module components/layout/WelcomeTutorialModal
 * Accessible first-visit onboarding dialog opened automatically when a user visits
 * the app, presenting the self-test walkthrough first followed by the real-life flow.
 */
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, BookOpen, Lock, Sparkles, UserCheck, X } from "lucide-react";
import {
  FINDER_REAL_STEPS,
  OWNER_REAL_STEPS,
  SELF_TEST_STEPS,
  TUTORIAL_STORAGE_KEY,
} from "@/components/tutorial/tutorialData";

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
      if (e.key === "Escape") {
        dismiss();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dismiss, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 sm:p-6"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="welcome-tutorial-title"
        className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-[12px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] text-[var(--ofi-ink)] p-5 sm:p-7 space-y-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--ofi-border)] pb-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Welcome guide · Easy to follow</span>
            </span>
            <h2
              id="welcome-tutorial-title"
              className="font-serif text-2xl sm:text-[28px] font-medium text-[var(--ofi-ink)] leading-snug"
            >
              How Oops! Found It works
            </h2>
          </div>

          <button
            type="button"
            onClick={dismiss}
            aria-label="Close tutorial popup"
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Tutorial 1 FIRST: Trying both sides yourself */}
        <section
          aria-labelledby="modal-self-test-heading"
          className="rounded-[10px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-4 sm:p-5 space-y-3.5"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
              <UserCheck className="h-3 w-3" aria-hidden="true" />
              <span>Tutorial 1 · Start here</span>
            </span>
            <h3
              id="modal-self-test-heading"
              className="font-serif text-xl font-medium text-[var(--ofi-ink)]"
            >
              If you are trying both sides by yourself
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
              Use <strong className="text-[var(--ofi-ink)]">Demo 1</strong> and{" "}
              <strong className="text-[var(--ofi-ink)]">Demo 2</strong> in the top
              bar to test two users—both can post Lost or Found items, click{" "}
              <strong className="text-[var(--ofi-ink)]">I found this</strong>{" "}
              directly on Lost posts without double listings, and receive alerts:
            </p>
          </div>

          <ol className="grid grid-cols-1 md:grid-cols-3 gap-3 list-none m-0 p-0">
            {SELF_TEST_STEPS.map((item) => (
              <li
                key={item.step}
                className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-3.5 space-y-1"
              >
                <span className="text-[11px] font-mono font-semibold uppercase text-[var(--ofi-primary-ink)]">
                  {item.step}
                </span>
                <p className="text-xs sm:text-[13px] font-semibold text-[var(--ofi-ink)]">
                  {item.title}
                </p>
                <p className="text-xs text-[var(--ofi-stone)] leading-relaxed">
                  {item.body}
                </p>
              </li>
            ))}
          </ol>
        </section>

        {/* Tutorial 2 SECOND: Real-world guide */}
        <section
          aria-labelledby="modal-real-flow-heading"
          className="space-y-3"
        >
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ofi-secondary-container)] text-[var(--ofi-secondary-ink)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider">
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Tutorial 2 · Real-life flow</span>
            </span>
            <h3
              id="modal-real-flow-heading"
              className="font-serif text-xl font-medium text-[var(--ofi-ink)]"
            >
              When two real people use the website
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] p-4 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ofi-primary-ink)]">
                Listing an item (2+ questions)
              </h4>
              <ol className="space-y-2 list-none m-0 p-0 text-xs text-[var(--ofi-stone)] leading-relaxed">
                {FINDER_REAL_STEPS.map((s) => (
                  <li key={s.step}>
                    <strong className="text-[var(--ofi-ink)]">
                      {s.step}. {s.title}:
                    </strong>{" "}
                    {s.body}
                  </li>
                ))}
              </ol>
            </div>

            <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] p-4 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
                Answering &amp; recovering your item
              </h4>
              <ol className="space-y-2 list-none m-0 p-0 text-xs text-[var(--ofi-stone)] leading-relaxed">
                {OWNER_REAL_STEPS.map((s) => (
                  <li key={s.step}>
                    <strong className="text-[var(--ofi-ink)]">
                      {s.step}. {s.title}:
                    </strong>{" "}
                    {s.body}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--ofi-border)]">
          <Link
            href="/tutorial"
            onClick={dismiss}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ofi-secondary-ink)] hover:underline min-h-[44px] px-1"
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Open full Tutorial page anytime</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/report/found"
              onClick={dismiss}
              className="ofi-btn-secondary text-xs px-4"
            >
              List an item with 2+ questions
            </Link>
            <button
              type="button"
              onClick={dismiss}
              className="ofi-btn-primary text-xs px-5 inline-flex items-center gap-1.5"
            >
              <span>Got it, start using site</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

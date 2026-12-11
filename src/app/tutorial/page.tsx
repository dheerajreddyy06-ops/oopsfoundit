"use client";

/**
 * @module app/tutorial/page
 * Plain-English tutorial placing "If you are trying both sides by yourself" first,
 * followed by the real-world Finder and Owner workflow, approximate matching,
 * and strict manual approval rules.
 */
import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  HelpCircle,
  Lock,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import {
  FINDER_REAL_STEPS,
  OWNER_REAL_STEPS,
  SELF_TEST_STEPS,
} from "@/components/tutorial/tutorialData";

export default function TutorialPage() {
  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-10">
      {/* Header */}
      <header className="space-y-4 border-b border-[var(--ofi-border)] pb-8">
        <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
          Simple guide · Step by step
        </span>
        <h1 className="font-serif text-[32px] sm:text-[40px] font-medium tracking-tight text-[var(--ofi-ink)] leading-[1.15]">
          How to use Oops! Found It
        </h1>
        <p className="text-sm sm:text-base text-[var(--ofi-stone)] leading-relaxed max-w-2xl">
          Anyone can list an item they found or lost with{" "}
          <strong className="text-[var(--ofi-ink)]">
            2 or more secret verification questions
          </strong>
          , and anyone who lost that item can answer those questions
          approximately and recover it—with{" "}
          <strong className="text-[var(--ofi-ink)]">
            zero Owner / Finder role switching
          </strong>
          .
        </p>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link href="/explore" className="ofi-btn-primary px-5">
            <Search className="h-4 w-4" aria-hidden="true" />
            <span>Browse found items</span>
          </Link>
          <Link href="/report/found" className="ofi-btn-secondary px-5">
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Report an item I found</span>
          </Link>
          <Link href="/report/lost" className="ofi-btn-secondary px-5">
            <span>Report an item I lost</span>
          </Link>
        </div>
      </header>

      {/* Tutorial 1 FIRST: Trying both sides by yourself */}
      <section
        aria-labelledby="demo-guide-heading"
        className="ofi-card p-6 sm:p-8 space-y-5"
      >
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] px-3 py-1 text-xs font-medium">
            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tutorial 1 · Start here</span>
          </span>
          <h2
            id="demo-guide-heading"
            className="font-serif text-2xl sm:text-3xl font-medium text-[var(--ofi-ink)]"
          >
            If you are trying both sides by yourself
          </h2>
          <p className="text-sm text-[var(--ofi-stone)] max-w-2xl">
            Use <strong className="text-[var(--ofi-ink)]">Demo 1</strong> and{" "}
            <strong className="text-[var(--ofi-ink)]">Demo 2</strong> in the top
            bar to test reporting as one user and responding as a second tester—no
            confusing role locks, and replying <strong>I found this</strong> on a
            Lost post asks details right there without creating duplicate entries:
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-3 gap-4 list-none m-0 p-0 text-xs sm:text-sm">
          {SELF_TEST_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-4 space-y-1.5"
            >
              <span className="text-[11px] font-mono font-semibold uppercase text-[var(--ofi-primary-ink)]">
                {item.step}
              </span>
              <p className="font-semibold text-[var(--ofi-ink)]">{item.title}</p>
              <p className="text-[var(--ofi-stone)] leading-relaxed">{item.body}</p>
            </li>
          ))}
        </ol>

        <div className="pt-1 flex flex-wrap gap-3">
          <Link
            href="/report/found"
            className="ofi-btn-primary inline-flex items-center gap-2 px-5 text-sm"
          >
            <span>Post an item with 2+ questions now</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            href="/explore"
            className="ofi-btn-secondary inline-flex items-center gap-2 px-5 text-sm"
          >
            <span>Browse &amp; recover items</span>
          </Link>
        </div>
      </section>

      {/* Tutorial 2 SECOND: The real-life guide */}
      <section aria-labelledby="real-guide-heading" className="space-y-6">
        <div className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--ofi-secondary-container)] text-[var(--ofi-secondary-ink)] px-3 py-1 text-xs font-medium">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Tutorial 2 · Real-life flow</span>
          </span>
          <h2
            id="real-guide-heading"
            className="font-serif text-2xl sm:text-3xl font-medium text-[var(--ofi-ink)]"
          >
            Real-life guide: When two different people use it
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Finder column */}
          <div className="ofi-card-muted p-6 space-y-5">
            <div className="space-y-1">
              <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-primary-ink)]">
                Step 1 · Listing
              </span>
              <h3 className="font-serif text-2xl font-medium text-[var(--ofi-ink)]">
                Anyone can list an item with 2+ questions
              </h3>
            </div>

            <ol className="space-y-4 list-none m-0 p-0">
              {FINDER_REAL_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-4 flex items-start gap-3.5"
                >
                  <span className="h-7 w-7 rounded-full bg-[var(--ofi-primary)] text-white text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-[var(--ofi-ink)]">
                      {item.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Owner column */}
          <div className="ofi-card-muted p-6 space-y-5">
            <div className="space-y-1">
              <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
                Step 2 · Recovery
              </span>
              <h3 className="font-serif text-2xl font-medium text-[var(--ofi-ink)]">
                Anyone who lost it can answer &amp; recover
              </h3>
            </div>

            <ol className="space-y-4 list-none m-0 p-0">
              {OWNER_REAL_STEPS.map((item) => (
                <li
                  key={item.step}
                  className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] p-4 flex items-start gap-3.5"
                >
                  <span className="h-7 w-7 rounded-full bg-[var(--ofi-secondary)] text-white text-xs font-mono font-semibold flex items-center justify-center shrink-0">
                    {item.step}
                  </span>
                  <div className="space-y-1">
                    <h4 className="text-sm font-semibold text-[var(--ofi-ink)]">
                      {item.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* Key Rules */}
      <section aria-labelledby="rules-heading" className="space-y-4">
        <h2
          id="rules-heading"
          className="font-serif text-2xl font-medium text-[var(--ofi-ink)]"
        >
          How questions &amp; safety checks work
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <article className="ofi-card p-5 space-y-2">
            <HelpCircle className="h-5 w-5 text-[var(--ofi-primary-ink)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[var(--ofi-ink)]">
              Approximate answers are fine
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
              You do not need exact wording or perfect spelling. Writing something
              close to the real detail gives the finder a clear match score.
            </p>
          </article>

          <article className="ofi-card p-5 space-y-2">
            <Lock className="h-5 w-5 text-[var(--ofi-secondary-ink)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[var(--ofi-ink)]">
              No automatic approval
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
              The AI never automatically hands over pickup instructions. Only the
              real Finder can click <strong>Confirm owner &amp; share pickup info</strong>.
            </p>
          </article>

          <article className="ofi-card p-5 space-y-2">
            <CheckCircle2 className="h-5 w-5 text-[var(--ofi-success)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[var(--ofi-ink)]">
              Photo inspection box
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
              When you upload a picture on a report page, a{" "}
              <strong>What does this image contain?</strong> box appears directly
              underneath the image listing detected items, brands, and colors.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}

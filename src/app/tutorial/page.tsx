"use client";

/**
 * @module app/tutorial/page
 * Plain-English tutorial explaining Owner vs Finder roles, uploading photos,
 * approximate security verification, human-confirmed handover, and demo testing.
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

const FINDER_STEPS = [
  {
    step: "1",
    title: "Post what you found",
    body: "Open Report item → I found an item. Upload a clear photo—AI will automatically show a box underneath saying what the image contains (item, brand, and colors).",
  },
  {
    step: "2",
    title: "Write secret questions only the owner knows",
    body: "Add 1 to 3 private security questions and the expected answer (for example: \"What sticker is on the right side?\" → \"Thor sticker\"). These expected answers stay encrypted and hidden from everyone else.",
  },
  {
    step: "3",
    title: "Add private pickup instructions",
    body: "Write where the genuine owner can meet or collect the item. Nobody sees this until you approve them.",
  },
  {
    step: "4",
    title: "Check answers & confirm manually",
    body: "When an owner claims your item and answers your questions, open Dashboard → Matches. Read their approximate answer and click Confirm owner & share pickup info. The site never auto-approves on its own.",
  },
] as const;

const OWNER_STEPS = [
  {
    step: "1",
    title: "Look in Browse (or report what you lost)",
    body: "Open Browse to check found items—newest listings always appear at the top with their listing time. You can also post on Report item → I lost an item so AI watches for matches automatically.",
  },
  {
    step: "2",
    title: "Click \"This is mine\"",
    body: "If you see your belonging on Browse, click This is mine and share a short note on where and roughly when you lost it.",
  },
  {
    step: "3",
    title: "Give an approximate answer",
    body: "Answer the finder's security questions on the match page. Exact word-for-word spelling is not needed—close descriptions, similar color words, or brief recall are fine.",
  },
  {
    step: "4",
    title: "Wait for finder confirmation & collect safely",
    body: "Once the finder checks your answers and clicks Confirm, your Pickup Pass unlocks with handover details. After getting your item back, click Mark returned.",
  },
] as const;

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
          Think of this website as a safe middleman between two people: a{" "}
          <strong className="text-[var(--ofi-ink)]">Finder</strong> who picked up
          an item, and an <strong className="text-[var(--ofi-ink)]">Owner</strong>{" "}
          who lost it. Pickup details stay private until the owner answers the
          finder&apos;s security questions and the finder personally confirms.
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

      {/* Owner vs Finder explained simply */}
      <section aria-labelledby="roles-heading" className="space-y-4">
        <h2
          id="roles-heading"
          className="font-serif text-2xl font-medium text-[var(--ofi-ink)]"
        >
          First, understand the two roles
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <article className="ofi-card p-6 space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] px-3 py-1 text-xs font-medium">
              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Finder (Found the item)</span>
            </div>
            <h3 className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
              The person holding the found item
            </h3>
            <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
              You found someone&apos;s belonging. You post basic visible details
              (and optional photo), set 1–3 secret questions, read the
              claimant&apos;s answers, and choose whether to share pickup instructions.
            </p>
          </article>

          <article className="ofi-card p-6 space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-[var(--ofi-secondary-container)] text-[var(--ofi-secondary-ink)] px-3 py-1 text-xs font-medium">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Owner (Lost the item)</span>
            </div>
            <h3 className="font-serif text-xl font-medium text-[var(--ofi-ink)]">
              The person who lost it
            </h3>
            <p className="text-sm text-[var(--ofi-stone)] leading-relaxed">
              You are looking for your lost item. You check Browse (or post a
              lost item report), click <strong>This is mine</strong> on matching
              found items, and give approximate answers to prove it is yours.
            </p>
          </article>
        </div>
      </section>

      {/* Step-by-step instructions for both sides */}
      <section
        aria-labelledby="steps-heading"
        className="grid grid-cols-1 lg:grid-cols-2 gap-6"
      >
        <h2 id="steps-heading" className="sr-only">
          Step-by-step instructions for finders and owners
        </h2>

        {/* Finder column */}
        <div className="ofi-card-muted p-6 space-y-5">
          <div className="space-y-1">
            <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-primary-ink)]">
              For Finders
            </span>
            <h3 className="font-serif text-2xl font-medium text-[var(--ofi-ink)]">
              If you found someone&apos;s item
            </h3>
          </div>

          <ol className="space-y-4 list-none m-0 p-0">
            {FINDER_STEPS.map((item) => (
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
              For Owners
            </span>
            <h3 className="font-serif text-2xl font-medium text-[var(--ofi-ink)]">
              If you lost your item
            </h3>
          </div>

          <ol className="space-y-4 list-none m-0 p-0">
            {OWNER_STEPS.map((item) => (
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
      </section>

      {/* Important rules */}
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
              close to the real detail (like &ldquo;marvel hammer sticker&rdquo;
              instead of &ldquo;thor&rdquo;, or close colors) gives a helpful
              match score for the finder.
            </p>
          </article>

          <article className="ofi-card p-5 space-y-2">
            <Lock className="h-5 w-5 text-[var(--ofi-secondary-ink)]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-[var(--ofi-ink)]">
              No automatic approval
            </h3>
            <p className="text-xs sm:text-sm text-[var(--ofi-stone)] leading-relaxed">
              The AI never automatically hands over pickup instructions—even on a
              high score. Only the real Finder can manually click{" "}
              <strong>Confirm owner &amp; share pickup info</strong>.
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

      {/* Testing Demo Mode cleanly */}
      <section
        aria-labelledby="demo-guide-heading"
        className="ofi-card p-6 sm:p-8 space-y-4"
      >
        <div className="space-y-1">
          <span className="text-xs font-medium uppercase tracking-wider text-[var(--ofi-secondary-ink)]">
            Trying both sides by yourself?
          </span>
          <h2
            id="demo-guide-heading"
            className="font-serif text-2xl font-medium text-[var(--ofi-ink)]"
          >
            How to test Owner &amp; Finder with demo accounts
          </h2>
          <p className="text-sm text-[var(--ofi-stone)] max-w-2xl">
            Because you cannot claim your own post, use the{" "}
            <strong className="text-[var(--ofi-ink)]">Owner / Finder</strong>{" "}
            buttons in the top bar (or on{" "}
            <Link href="/auth" className="text-[var(--ofi-primary-ink)] underline">
              Sign in
            </Link>
            ) to switch between two separate people:
          </p>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-3 gap-4 list-none m-0 p-0 text-xs sm:text-sm">
          <li className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-4 space-y-1">
            <p className="font-semibold text-[var(--ofi-ink)]">
              Step A · Switch to Finder (Maya)
            </p>
            <p className="text-[var(--ofi-stone)] leading-relaxed">
              Click <strong>Finder</strong> in the top bar, open{" "}
              <strong>Report item → I found an item</strong>, and post a found
              item with a private question and pickup note.
            </p>
          </li>
          <li className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-4 space-y-1">
            <p className="font-semibold text-[var(--ofi-ink)]">
              Step B · Switch to Owner (Alex)
            </p>
            <p className="text-[var(--ofi-stone)] leading-relaxed">
              Click <strong>Owner</strong> in the top bar, go to{" "}
              <strong>Browse</strong>, click <strong>This is mine</strong> on
              Maya&apos;s item, and submit an approximate answer.
            </p>
          </li>
          <li className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-4 space-y-1">
            <p className="font-semibold text-[var(--ofi-ink)]">
              Step C · Switch back to Finder (Maya)
            </p>
            <p className="text-[var(--ofi-stone)] leading-relaxed">
              Click <strong>Switch to Demo Finder</strong> (or{" "}
              <strong>Finder</strong> in the top bar), review Alex&apos;s answer,
              and click <strong>Confirm owner &amp; share pickup info</strong>.
            </p>
          </li>
        </ol>

        <div className="pt-2">
          <Link
            href="/auth"
            className="ofi-btn-primary inline-flex items-center gap-2 px-5 text-sm"
          >
            <span>Try Demo Owner or Finder now</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}

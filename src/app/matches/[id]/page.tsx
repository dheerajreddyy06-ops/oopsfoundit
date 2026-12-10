"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Lock,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Tag,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { CaseCard } from "@/components/CaseCard";
import { ConfidenceMeter } from "@/components/ConfidenceMeter";
import {
  getMatchBundle,
  markMatchAsRecovered,
  requestOwnershipVerification,
  submitFinderDecision,
  submitVerificationAnswers,
} from "@/services/data-client";
import type { ItemReport, MatchRecord } from "@/types";

const STEP_ORDER = [
  { key: "matched", label: "Matched" },
  { key: "answered", label: "Answered" },
  { key: "confirmed", label: "Confirmed" },
  { key: "returned", label: "Returned" },
] as const;

export default function MatchDetailPage() {
  const params = useParams<{ id: string }>();
  const matchId = params.id;
  const {
    user,
    loading: authLoading,
    getCallerSession,
    refreshNotifications,
    enterDemoPersona,
  } = useAuth();

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [lostReport, setLostReport] = useState<ItemReport | null>(null);
  const [foundReport, setFoundReport] = useState<ItemReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [answers, setAnswers] = useState<string[]>([]);
  const [decisionNote, setDecisionNote] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadBundle = useCallback(async () => {
    const session = getCallerSession();
    if (!session || !matchId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const bundle = await getMatchBundle(session, matchId);
      if (!bundle) {
        setError("Match not found or you are not part of this item.");
        setMatch(null);
      } else {
        setMatch(bundle.match);
        setLostReport(bundle.lostReport);
        setFoundReport(bundle.foundReport);

        const activeQuestions =
          bundle.match.verificationQuestions.length > 0
            ? bundle.match.verificationQuestions
            : bundle.foundReport?.verificationQuestions || [];

        if (bundle.match.claimantAnswers.length > 0) {
          setAnswers(bundle.match.claimantAnswers);
        } else {
          setAnswers(Array(Math.max(1, activeQuestions.length)).fill(""));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load match.");
    } finally {
      setLoading(false);
    }
  }, [getCallerSession, matchId]);

  useEffect(() => {
    setFeedback(null);
    setError(null);
    setDecisionNote("");
  }, [user?.uid]);

  useEffect(() => {
    if (!authLoading) {
      void loadBundle();
    }
  }, [authLoading, loadBundle]);

  const activeQuestions =
    match && match.verificationQuestions.length > 0
      ? match.verificationQuestions
      : foundReport?.verificationQuestions &&
          foundReport.verificationQuestions.length > 0
        ? foundReport.verificationQuestions
        : [
            `Describe one non-public detail about your ${
              foundReport?.title || "item"
            } that helps confirm it is yours.`,
          ];

  async function handleSubmitAnswers(e: React.FormEvent) {
    e.preventDefault();
    const session = getCallerSession();
    if (!session || !match || !foundReport) return;

    if (!answers.some((a) => a.trim())) {
      setError("Please share at least one detail you remember before submitting.");
      return;
    }

    setBusyAction("submit");
    setError(null);
    try {
      let currentMatch = match;
      if (currentMatch.status === "candidate") {
        currentMatch = await requestOwnershipVerification(
          session,
          currentMatch,
          foundReport
        );
        setMatch(currentMatch);
      }

      const questionsForSubmit =
        currentMatch.verificationQuestions.length > 0
          ? currentMatch.verificationQuestions
          : activeQuestions;

      const normalizedAnswers = questionsForSubmit.map(
        (_, idx) => answers[idx]?.trim() || "(Cannot recall this detail)"
      );

      const updated = await submitVerificationAnswers(
        session,
        { ...currentMatch, verificationQuestions: questionsForSubmit },
        foundReport,
        normalizedAnswers
      );
      setMatch(updated);
      setFeedback(
        "Answer sent! The finder will confirm and unlock pickup details."
      );
      await refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send answer.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleFinderDecision(decision: "approve" | "reject") {
    const session = getCallerSession();
    if (!session || !match) return;
    setBusyAction(decision);
    setError(null);
    try {
      const updated = await submitFinderDecision(
        session,
        match,
        decision,
        decisionNote
      );
      setMatch(updated);
      setFeedback(
        decision === "approve"
          ? "Confirmed! Pickup details are now unlocked."
          : "Marked as not a match."
      );
      await refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save your decision."
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleMarkRecovered() {
    const session = getCallerSession();
    if (!session || !match) return;
    setBusyAction("recover");
    setError(null);
    try {
      const updated = await markMatchAsRecovered(session, match);
      setMatch(updated);
      if (lostReport) setLostReport({ ...lostReport, status: "recovered" });
      if (foundReport) setFoundReport({ ...foundReport, status: "recovered" });
      setFeedback("Item marked as returned.");
      await refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not mark item returned."
      );
    } finally {
      setBusyAction(null);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 flex items-center justify-center gap-2 text-sm text-[#B8B8BE]">
        <Loader2 className="h-5 w-5 animate-spin text-[#36D67E]" />
        <span>Loading match...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-3xl font-semibold tracking-tight text-[#F2F2F5]">
          Sign in to view this match
        </h1>
        <p className="text-sm text-[#B8B8BE]">
          Sign in to answer the security question or confirm ownership.
        </p>
        <Link
          href="/auth"
          className="inline-flex items-center justify-center min-h-[44px] rounded-[8px] bg-[#F4F4F6] px-5 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors"
        >
          Sign in / Demo mode
        </Link>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-2xl font-semibold text-[#F2F2F5]">
          {error || "Match unavailable."}
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#C9BEFF] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to dashboard</span>
        </Link>
      </div>
    );
  }

  const isClaimant = user.uid === match.lostOwnerId;
  const isFinder = user.uid === match.foundOwnerId;
  const attemptsUsed = Number(match.verificationAttempts || 0);
  const attemptsRemaining = Math.max(0, 5 - attemptsUsed);
  const itemTitle =
    foundReport?.title || lostReport?.title || "Potential Match";
  const thumbUrl = foundReport?.imageUrl || lostReport?.imageUrl || null;
  const currentStepIdx =
    match.status === "recovered"
      ? 3
      : match.status === "verified"
        ? 2
        : match.status === "verification_submitted" || match.status === "rejected"
          ? 1
          : 0;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10 space-y-8">
      {/* Top Breadcrumb + Clean 4-Step Progress Bar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#B8B8BE] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to dashboard</span>
          </Link>

          <span className="rounded-full bg-white/5 border border-white/15 px-3 py-1 text-xs font-medium text-[#ECECF0]">
            {isFinder ? "You are the finder" : "You are the owner"}
          </span>
        </div>

        <div className="glass-panel rounded-[14px] p-4">
          <div className="grid grid-cols-4 gap-2">
            {STEP_ORDER.map((step, idx) => {
              const completed = idx <= currentStepIdx;
              const isRejected = match.status === "rejected" && idx === 2;
              return (
                <div
                  key={step.key}
                  className="flex flex-col items-center text-center gap-1.5"
                >
                  <div
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-mono font-semibold ${
                      isRejected
                        ? "border border-rose-400/35 bg-rose-500/20 text-rose-200"
                        : completed
                          ? "bg-[#36D67E] text-[#050507]"
                          : "bg-white/5 text-[#B8B8BE] border border-white/15"
                    }`}
                  >
                    {isRejected ? "!" : idx + 1}
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      completed ? "text-[#F2F2F5]" : "text-[#B8B8BE]"
                    }`}
                  >
                    {isRejected ? "Not confirmed" : step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[8px] border border-rose-400/35 bg-rose-950/60 p-4 text-sm text-rose-200"
        >
          {error}
        </div>
      )}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-[8px] border border-emerald-400/35 bg-emerald-950/60 p-4 text-sm text-emerald-200 font-medium"
        >
          {feedback}
        </div>
      )}

      {/* Primary Action Area */}
      {match.status === "verified" || match.status === "recovered" ? (
        /* Recovery Confirmation View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <section className="lg:col-span-7 space-y-6">
            <div className="space-y-3">
              <span className="inline-flex items-center gap-1.5 w-fit px-3 py-1 rounded-full border border-emerald-400/30 bg-emerald-500/15 text-emerald-300 text-xs font-medium">
                <CheckCircle2 className="h-4 w-4" />
                <span>
                  {match.status === "recovered"
                    ? "Item returned — case complete"
                    : "Ownership verified"}
                </span>
              </span>
              <h1 className="text-[30px] lg:text-[38px] font-semibold tracking-tight text-[#F2F2F5] leading-[1.15]">
                {match.status === "recovered"
                  ? `Your ${itemTitle} has been returned.`
                  : `Your ${itemTitle} is ready for pickup.`}
              </h1>
              <p className="text-base text-[#B8B8BE] max-w-prose leading-relaxed">
                {match.status === "recovered"
                  ? "This recovery case is closed and both posts are marked returned."
                  : "Present your reference code and review the finder's pickup instructions on the pass."}
              </p>
            </div>

            <div className="glass-panel rounded-[14px] p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#F2F2F5]">
                Recovery progress
              </h2>
              <ol className="space-y-4">
                <li className="flex items-start gap-3">
                  <CheckCircle2 className="h-5 w-5 text-[#36D67E] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[13px] font-medium text-[#F2F2F5]">
                      Ownership confirmed
                    </p>
                    <p className="text-sm text-[#B8B8BE]">
                      Answers matched the finder&apos;s private verification log.
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 border-t border-white/10 pt-4">
                  <PackageCheck className="h-5 w-5 text-[#C9BEFF] mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[13px] font-medium text-[#F2F2F5]">
                      Pickup instructions unlocked
                    </p>
                    <p className="text-sm text-[#B8B8BE]">
                      {match.finderDecisionNote ||
                        "Verified by finder for safe public handover."}
                    </p>
                  </div>
                </li>
                <li className="flex items-start gap-3 border-t border-white/10 pt-4">
                  <BadgeCheck
                    className={`h-5 w-5 mt-0.5 shrink-0 ${
                      match.status === "recovered"
                        ? "text-[#36D67E]"
                        : "text-[#B8B8BE]"
                    }`}
                  />
                  <div>
                    <p className="text-[13px] font-medium text-[#F2F2F5]">
                      {match.status === "recovered"
                        ? "Collected & closed"
                        : "Collect in person & close case"}
                    </p>
                    <p className="text-sm text-[#B8B8BE]">
                      {match.status === "recovered"
                        ? "Handover completed safely."
                        : "Once handed over, mark the item as returned."}
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </section>

          {/* Right Pickup Pass Card */}
          <aside className="lg:col-span-5">
            <div className="glass-panel rounded-[14px] p-6 lg:p-7 space-y-5">
              <div className="flex items-center gap-4 pb-4 border-b border-white/10">
                {thumbUrl ? (
                  <img
                    src={thumbUrl}
                    alt={itemTitle}
                    className="w-16 h-16 object-cover rounded-[8px] border border-white/15 shrink-0"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-[8px] border border-white/15 bg-[#0D0D11] flex items-center justify-center text-[#B8B8BE] shrink-0">
                    <Tag className="h-5 w-5" />
                  </div>
                )}
                <div>
                  <span className="text-xs font-mono uppercase tracking-wider text-[#C9BEFF]">
                    Pickup pass
                  </span>
                  <h2 className="text-xl font-semibold text-[#F2F2F5]">
                    {itemTitle}
                  </h2>
                </div>
              </div>

              <dl className="space-y-3.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[13px] font-medium text-[#B8B8BE]">
                    Reference code
                  </dt>
                  <dd className="font-mono text-xs font-medium text-[#F2F2F5] bg-[#0D0D11] border border-white/15 px-2.5 py-1 rounded-[4px] tabular-nums">
                    {match.casePairCode}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[13px] font-medium text-[#B8B8BE]">
                    Location
                  </dt>
                  <dd className="text-[13px] font-medium text-[#F2F2F5] text-right">
                    {foundReport?.locationArea || "Community pickup"}
                  </dd>
                </div>
                <div className="pt-3 border-t border-white/10 space-y-1.5">
                  <dt className="text-[13px] font-medium text-[#B8B8BE]">
                    Pickup instructions
                  </dt>
                  <dd className="rounded-[8px] border border-white/15 bg-[#0D0D11]/90 p-3.5 text-sm text-[#ECECF0]">
                    {match.unlockedHandoffInstructions ||
                      "Ownership verified! Coordinate pickup at a safe public spot."}
                  </dd>
                </div>
              </dl>

              <div className="pt-2 border-t border-white/10">
                {match.status === "verified" ? (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleMarkRecovered()}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#F4F4F6] px-5 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === "recover" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>Mark item as returned</span>
                  </button>
                ) : (
                  <Link
                    href="/dashboard"
                    className="w-full min-h-[44px] inline-flex items-center justify-center rounded-[8px] bg-[#F4F4F6] px-5 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors"
                  >
                    Return to dashboard
                  </Link>
                )}
              </div>
            </div>
          </aside>
        </div>
      ) : (
        /* Verification & Review View */
        <div className="max-w-2xl mx-auto space-y-6">
          <header className="space-y-2">
            <span className="text-xs font-mono font-medium uppercase tracking-wider text-[#C9BEFF]">
              Private verification · {match.casePairCode}
            </span>
            <h1 className="text-[30px] lg:text-[38px] font-semibold tracking-tight text-[#F2F2F5] leading-[1.15]">
              {isFinder
                ? match.status === "verification_submitted"
                  ? "Confirm this belongs to the claimant."
                  : "Waiting for owner verification."
                : "Confirm this item is yours."}
            </h1>
            <p className="text-sm text-[#B8B8BE]">
              {isFinder
                ? "AI confidence and answer checks are advisory only — your manual approval unlocks pickup info."
                : "Answer what you remember below. Exact wording isn't required, and confidential answers remain private."}
            </p>
          </header>

          {/* Matched Item Summary Strip */}
          <div className="glass-panel rounded-[14px] p-4 flex items-center gap-4">
            {thumbUrl ? (
              <img
                src={thumbUrl}
                alt={itemTitle}
                className="w-20 h-16 object-cover rounded-[8px] border border-white/15 shrink-0"
              />
            ) : (
              <div className="w-20 h-16 rounded-[8px] border border-white/15 bg-[#0D0D11] flex items-center justify-center text-[#B8B8BE] shrink-0">
                <Tag className="h-5 w-5" />
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-base font-semibold text-[#F2F2F5] truncate">
                {itemTitle}
              </h2>
              <p className="text-xs text-[#B8B8BE] tabular-nums">
                {foundReport?.locationArea || lostReport?.locationArea} ·{" "}
                {Math.round(match.confidenceScore * 100)}% AI match
              </p>
            </div>
          </div>

          {/* Interactive Verification Card */}
          <section className="glass-panel rounded-[14px] p-6 lg:p-8 space-y-5">
            {isClaimant &&
            (match.status === "candidate" ||
              match.status === "verification_requested" ||
              match.status === "rejected") ? (
              <form
                onSubmit={(e) => void handleSubmitAnswers(e)}
                className="space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#36D67E]">
                    <Lock className="h-3.5 w-3.5" />
                    <span>Security questions from finder</span>
                  </span>
                  <div className="flex items-center gap-2">
                    {attemptsUsed > 0 && (
                      <span className="rounded-full border border-amber-400/30 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-200 tabular-nums">
                        {attemptsRemaining} attempt
                        {attemptsRemaining === 1 ? "" : "s"} left
                      </span>
                    )}
                    <span className="rounded-full bg-white/5 border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-[#B8B8BE]">
                      Exact wording not required
                    </span>
                  </div>
                </div>

                {activeQuestions.map((question, idx) => (
                  <div key={idx} className="space-y-1.5">
                    <label
                      htmlFor={`verification-answer-${idx}`}
                      className="block text-[13px] font-medium text-[#ECECF0]"
                    >
                      {idx + 1}. {question}
                    </label>
                    <input
                      id={`verification-answer-${idx}`}
                      name={`verification-answer-${idx}`}
                      type="text"
                      value={answers[idx] || ""}
                      onChange={(e) => {
                        const next = [...answers];
                        next[idx] = e.target.value;
                        setAnswers(next);
                      }}
                      placeholder="Share what you remember (leave blank if unsure)..."
                      className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
                    />
                  </div>
                ))}

                {attemptsUsed >= 5 ? (
                  <div className="rounded-[8px] border border-rose-400/35 bg-rose-950/60 p-3 text-xs text-rose-200">
                    Maximum 5 verification attempts reached for this match.
                  </div>
                ) : (
                  <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
                    <Link
                      href="/dashboard"
                      className="inline-flex items-center min-h-[44px] text-sm font-medium text-[#B8B8BE] hover:text-white"
                    >
                      Not my item
                    </Link>
                    <button
                      type="submit"
                      disabled={busyAction !== null}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#F4F4F6] px-6 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {busyAction === "submit" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      <span>
                        {busyAction === "submit"
                          ? "Submitting..."
                          : "Submit verification"}
                      </span>
                    </button>
                  </div>
                )}
              </form>
            ) : isClaimant && match.status === "verification_submitted" ? (
              <div className="space-y-4">
                <h2 className="text-2xl font-semibold text-[#F2F2F5]">
                  Waiting for the finder to confirm
                </h2>
                <p className="text-sm text-[#B8B8BE]">
                  Your answers have been sent securely. As soon as the finder
                  approves, pickup instructions will appear here.
                </p>
                {user.isDemo && (
                  <button
                    type="button"
                    onClick={() => void enterDemoPersona("finder")}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-[8px] bg-[#F4F4F6] px-4 text-xs font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer"
                  >
                    <span>Switch to Demo Finder to review →</span>
                  </button>
                )}
              </div>
            ) : isFinder &&
              (match.status === "candidate" ||
                match.status === "verification_requested") ? (
              <div className="space-y-4">
                <h2 className="text-2xl font-semibold text-[#F2F2F5]">
                  Waiting for the owner to answer
                </h2>
                <p className="text-sm text-[#B8B8BE]">
                  You&apos;ll receive an alert as soon as the claimant submits
                  their verification response.
                </p>
                {user.isDemo && (
                  <button
                    type="button"
                    onClick={() => void enterDemoPersona("seeker")}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-[8px] bg-[#F4F4F6] px-4 text-xs font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer"
                  >
                    <span>Switch to Demo Owner to answer →</span>
                  </button>
                )}
              </div>
            ) : isFinder && match.status === "verification_submitted" ? (
              <div className="space-y-5">
                <div className="rounded-[10px] border border-white/15 bg-[#0D0D11]/90 p-4 space-y-3">
                  {match.verificationQuestions.map((q, idx) => (
                    <div key={idx} className="text-sm space-y-0.5">
                      <p className="text-xs text-[#B8B8BE]">
                        {idx + 1}. {q}
                      </p>
                      <p className="font-medium text-[#F2F2F5]">
                        &ldquo;{match.claimantAnswers[idx] || "No response"}
                        &rdquo;
                      </p>
                    </div>
                  ))}
                </div>

                {match.advisoryEvaluation && (
                  <div className="rounded-[10px] border border-emerald-400/25 bg-emerald-950/40 p-4 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-medium text-[#36D67E]">
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          AI advisory check (
                          {Math.round(match.advisoryEvaluation.score * 100)}%) —
                          You decide
                        </span>
                      </span>
                      <span className="uppercase">
                        {match.advisoryEvaluation.verdict.replace("_", " ")}
                      </span>
                    </div>
                    <p className="text-xs text-[#ECECF0] leading-relaxed">
                      {match.advisoryEvaluation.summary}
                    </p>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="finder-decision-note"
                    className="block text-xs font-medium text-[#B8B8BE] mb-1.5"
                  >
                    Optional note for the owner
                  </label>
                  <input
                    id="finder-decision-note"
                    name="finder-decision-note"
                    type="text"
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Optional message for the owner..."
                    className="glass-input min-h-[44px] w-full rounded-[8px] px-3.5 py-2 text-sm"
                  />
                </div>

                <div className="flex flex-wrap gap-3 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleFinderDecision("approve")}
                    className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[8px] bg-[#F4F4F6] px-5 text-sm font-semibold text-[#050507] hover:bg-[#36D67E] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === "approve" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>Confirm owner &amp; share pickup info</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleFinderDecision("reject")}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-[8px] border border-rose-400/35 bg-rose-950/40 px-4 text-sm font-medium text-rose-200 hover:bg-rose-950/70 cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === "reject" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <XCircle className="h-4 w-4" />
                    )}
                    <span>Not a match</span>
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      )}

      {/* AI Match Analysis & Side-by-Side Comparison */}
      <section className="glass-panel rounded-[14px] p-6 space-y-5">
        <ConfidenceMeter
          confidenceScore={match.confidenceScore}
          subScores={match.subScores}
          matchingMode={match.matchingMode}
          explanation={match.explanation}
        />

        <details className="space-y-4">
          <summary className="cursor-pointer text-xs font-medium text-[#B8B8BE] hover:text-[#F2F2F5] flex items-center justify-between list-none pt-3 border-t border-white/10">
            <span>Compare lost &amp; found posts</span>
            <ChevronDown className="h-4 w-4" />
          </summary>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-2">
            {lostReport && <CaseCard report={lostReport} />}
            {foundReport && <CaseCard report={foundReport} />}
          </div>
        </details>
      </section>
    </div>
  );
}

"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  Unlock,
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
      // Seamless 1-click transition: automatically request questions first if still candidate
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
      setFeedback("Awesome! Item marked as returned.");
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
      <div className="max-w-4xl mx-auto px-4 py-16 flex items-center justify-center gap-2 text-sm text-[#475569]">
        <Loader2 className="h-5 w-5 animate-spin text-[#D97706]" />
        <span>Loading match...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0F172A]">
          Sign in to view this match
        </h1>
        <p className="text-sm text-[#475569]">
          Sign in to answer the security question or confirm ownership.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Sign In / Demo Mode
        </Link>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="font-serif text-2xl text-[#0F172A]">
          {error || "Match unavailable."}
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to My Activity</span>
        </Link>
      </div>
    );
  }

  const isClaimant = user.uid === match.lostOwnerId;
  const isFinder = user.uid === match.foundOwnerId;
  const attemptsUsed = Number(match.verificationAttempts || 0);
  const attemptsRemaining = Math.max(0, 5 - attemptsUsed);
  const currentStepIdx =
    match.status === "recovered"
      ? 3
      : match.status === "verified"
        ? 2
        : match.status === "verification_submitted" || match.status === "rejected"
          ? 1
          : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Header & Clean 4-Step Bar */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to My Activity</span>
          </Link>

          <span className="text-xs font-medium bg-[#F3EFE6] border border-[#E7E2D8] px-3 py-1 rounded-md text-[#0F172A]">
            {isFinder ? "You are the Finder" : "You are the Owner"}
          </span>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A]">
          {foundReport?.title || lostReport?.title || "Potential Match"}
        </h1>

        <div className="rounded-xl border border-[#E7E2D8] bg-white p-4">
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
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                      isRejected
                        ? "bg-[#DC2626] text-white"
                        : completed
                          ? "bg-[#059669] text-white"
                          : "bg-[#F3EFE6] text-[#475569] border border-[#E7E2D8]"
                    }`}
                  >
                    {isRejected ? "!" : idx + 1}
                  </div>
                  <span
                    className={`text-xs font-medium ${
                      completed ? "text-[#0F172A]" : "text-[#475569]"
                    }`}
                  >
                    {isRejected ? "Not Confirmed" : step.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-4 text-sm text-[#DC2626]">
          {error}
        </div>
      )}
      {feedback && (
        <div className="rounded-xl border border-[#059669]/30 bg-[#ECFDF5] p-4 text-sm text-[#059669] font-medium">
          {feedback}
        </div>
      )}

      {/* Single Clear Next-Step Action Card */}
      <section className="rounded-2xl border-2 border-[#D97706]/30 bg-white p-6 space-y-5 shadow-xs">
        {match.status === "recovered" ? (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#059669]/30 p-5 space-y-2">
            <div className="flex items-center gap-2 text-base font-semibold text-[#059669]">
              <CheckCircle2 className="h-5 w-5" />
              <span>Item Returned — Case Complete!</span>
            </div>
            {match.unlockedHandoffInstructions && (
              <p className="text-sm text-[#0F172A]">
                Pickup note: {match.unlockedHandoffInstructions}
              </p>
            )}
          </div>
        ) : match.status === "verified" ? (
          <div className="rounded-xl bg-[#ECFDF5] border border-[#059669]/30 p-5 space-y-4">
            <div className="flex items-center gap-2 text-base font-semibold text-[#059669]">
              <Unlock className="h-5 w-5" />
              <span>Ownership Confirmed — Pickup Details</span>
            </div>
            <p className="text-sm text-[#0F172A] bg-white rounded-lg border border-[#059669]/20 p-4">
              {match.unlockedHandoffInstructions ||
                "Ownership confirmed! Arrange pickup at a safe public place."}
            </p>
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleMarkRecovered()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E293B] cursor-pointer disabled:opacity-60"
            >
              {busyAction === "recover" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
              )}
              <span>Mark Item as Returned</span>
            </button>
          </div>
        ) : isClaimant &&
          (match.status === "candidate" ||
            match.status === "verification_requested" ||
            match.status === "rejected") ? (
          <form onSubmit={(e) => void handleSubmitAnswers(e)} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B45309]">
                  <Lock className="h-3.5 w-3.5" />
                  <span>Step 2 • Quick Ownership Check</span>
                </span>
                <h2 className="font-serif text-2xl font-semibold text-[#0F172A] mt-0.5">
                  Answer what you remember to claim this item
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {attemptsUsed > 0 && (
                  <span className="rounded-md bg-[#FEF3C7] px-2.5 py-1 text-[11px] font-medium text-[#B45309]">
                    {attemptsRemaining} attempt{attemptsRemaining === 1 ? "" : "s"} left
                  </span>
                )}
                <span className="rounded-md bg-[#F3EFE6] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
                  Exact wording not required
                </span>
              </div>
            </div>

            {activeQuestions.map((question, idx) => (
              <div key={idx} className="space-y-1.5">
                <label
                  htmlFor={`verification-answer-${idx}`}
                  className="block text-sm font-medium text-[#0F172A]"
                >
                  {activeQuestions.length > 1 ? `${idx + 1}. ` : ""}
                  {question}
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
                  className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none"
                />
              </div>
            ))}

            {attemptsUsed >= 5 ? (
              <div className="rounded-lg border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
                Maximum 5 verification attempts reached for this match. Please contact the finder if your post was declined in error.
              </div>
            ) : (
              <button
                type="submit"
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer disabled:opacity-60"
              >
                {busyAction === "submit" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ShieldCheck className="h-4 w-4" />
                )}
                <span>
                  {busyAction === "submit" ? "Sending..." : "Submit My Answer"}
                </span>
              </button>
            )}
          </form>
        ) : isClaimant && match.status === "verification_submitted" ? (
          <div className="space-y-3">
            <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">
              Waiting for the finder to confirm
            </h2>
            <p className="text-sm text-[#475569]">
              Your answer has been sent. As soon as the finder approves, pickup details will appear right here.
            </p>
            {user.isDemo && (
              <button
                type="button"
                onClick={() => void enterDemoPersona("finder")}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F172A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E293B] cursor-pointer"
              >
                <span>Switch to Demo Finder to Review →</span>
              </button>
            )}
          </div>
        ) : isFinder &&
          (match.status === "candidate" ||
            match.status === "verification_requested") ? (
          <div className="space-y-3">
            <h2 className="font-serif text-2xl font-semibold text-[#0F172A]">
              Waiting for the owner to answer your question
            </h2>
            <p className="text-sm text-[#475569]">
              You&apos;ll get an alert as soon as they respond so you can approve and share pickup info.
            </p>
            {user.isDemo && (
              <button
                type="button"
                onClick={() => void enterDemoPersona("seeker")}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-4 py-2 text-xs font-semibold text-white hover:bg-[#B45309] cursor-pointer"
              >
                <span>Switch to Demo Owner to Answer →</span>
              </button>
            )}
          </div>
        ) : isFinder && match.status === "verification_submitted" ? (
          <div className="space-y-4">
            <div>
              <span className="text-xs font-medium text-[#059669]">
                Step 3 • Your Confirmation
              </span>
              <h2 className="font-serif text-2xl font-semibold text-[#0F172A] mt-0.5">
                Does this match the real owner?
              </h2>
            </div>

            <div className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] p-4 space-y-2">
              {match.verificationQuestions.map((q, idx) => (
                <div key={idx} className="text-sm">
                  <p className="text-xs text-[#475569]">{q}</p>
                  <p className="font-semibold text-[#0F172A] mt-0.5">
                    &ldquo;{match.claimantAnswers[idx] || "No response"}&rdquo;
                  </p>
                </div>
              ))}
            </div>

            {match.advisoryEvaluation && (
              <div className="rounded-lg border border-[#D97706]/30 bg-[#F3EFE6] p-3.5 space-y-1">
                <div className="flex items-center justify-between text-xs font-semibold text-[#B45309]">
                  <span className="inline-flex items-center gap-1">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>
                      AI Check ({Math.round(match.advisoryEvaluation.score * 100)}%) — You decide
                    </span>
                  </span>
                  <span className="uppercase text-[#0F172A]">
                    {match.advisoryEvaluation.verdict.replace("_", " ")}
                  </span>
                </div>
                <p className="text-xs text-[#0F172A]">
                  {match.advisoryEvaluation.summary}
                </p>
              </div>
            )}

            <label htmlFor="finder-decision-note" className="sr-only">
              Optional message for the owner
            </label>
            <input
              id="finder-decision-note"
              name="finder-decision-note"
              type="text"
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
              placeholder="Optional message for the owner..."
              className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2 text-sm text-[#0F172A] focus:border-[#059669] focus:outline-none"
            />

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleFinderDecision("approve")}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#059669] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#047857] cursor-pointer disabled:opacity-60"
              >
                {busyAction === "approve" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                <span>Confirm Owner &amp; Share Pickup Info</span>
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() => void handleFinderDecision("reject")}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#DC2626] bg-white px-4 py-2.5 text-sm font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-60"
              >
                {busyAction === "reject" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <XCircle className="h-4 w-4" />
                )}
                <span>Not a Match</span>
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* AI Match Summary & Side-by-Side Items */}
      <section className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-5">
        <ConfidenceMeter
          confidenceScore={match.confidenceScore}
          subScores={match.subScores}
          matchingMode={match.matchingMode}
          explanation={match.explanation}
        />

        <details open className="space-y-4">
          <summary className="cursor-pointer text-xs font-semibold text-[#475569] hover:text-[#0F172A] flex items-center justify-between list-none pt-2 border-t border-[#E7E2D8]">
            <span>Compare Lost &amp; Found Posts</span>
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

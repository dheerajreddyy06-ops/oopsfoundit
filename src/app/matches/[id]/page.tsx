"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Lock,
  ShieldAlert,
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
  { key: "candidate", label: "Matched" },
  { key: "verification_requested", label: "Questions Ready" },
  { key: "verification_submitted", label: "Answers Submitted" },
  { key: "verified", label: "Verified" },
  { key: "recovered", label: "Recovered" },
] as const;

export default function MatchDetailPage() {
  const params = useParams<{ id: string }>();
  const matchId = params.id;
  const { user, loading: authLoading, getCallerSession, refreshNotifications } =
    useAuth();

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
        setError("Match record not found or you are not a participant.");
        setMatch(null);
      } else {
        setMatch(bundle.match);
        setLostReport(bundle.lostReport);
        setFoundReport(bundle.foundReport);
        const qLen = bundle.match.verificationQuestions.length;
        if (bundle.match.claimantAnswers.length > 0) {
          setAnswers(bundle.match.claimantAnswers);
        } else {
          setAnswers(Array(qLen).fill(""));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load match.");
    } finally {
      setLoading(false);
    }
  }, [getCallerSession, matchId]);

  useEffect(() => {
    if (!authLoading) {
      void loadBundle();
    }
  }, [authLoading, loadBundle]);

  async function handleStartVerification() {
    const session = getCallerSession();
    if (!session || !match || !foundReport) return;
    setBusyAction("request");
    setError(null);
    try {
      const updated = await requestOwnershipVerification(
        session,
        match,
        foundReport
      );
      setMatch(updated);
      setAnswers(Array(updated.verificationQuestions.length).fill(""));
      setFeedback("Private verification questions prepared for you to answer.");
      await refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not start verification."
      );
    } finally {
      setBusyAction(null);
    }
  }

  async function handleSubmitAnswers(e: React.FormEvent) {
    e.preventDefault();
    const session = getCallerSession();
    if (!session || !match || !foundReport) return;

    if (!answers.some((a) => a.trim())) {
      setError(
        "Please answer at least one verification detail you remember before submitting."
      );
      return;
    }

    const normalizedAnswers = match.verificationQuestions.map(
      (_, idx) => answers[idx]?.trim() || "(Cannot recall this detail)"
    );

    setBusyAction("submit");
    setError(null);
    try {
      const updated = await submitVerificationAnswers(
        session,
        match,
        foundReport,
        normalizedAnswers
      );
      setMatch(updated);
      setFeedback(
        "Answers submitted! The finder has been notified for manual ownership confirmation."
      );
      await refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit answers."
      );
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
          ? "Ownership approved! Handoff instructions are now unlocked for the claimant."
          : "Claim rejected. Private handoff details remain locked."
      );
      await refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record decision."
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
      setFeedback("Case closed! Both lost and found reports are marked recovered.");
      await refreshNotifications();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to mark recovered."
      );
    } finally {
      setBusyAction(null);
    }
  }

  if (authLoading || loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-16 flex items-center justify-center gap-2 text-sm text-[#475569]">
        <Loader2 className="h-5 w-5 animate-spin text-[#D97706]" />
        <span>Loading match casefile...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-semibold text-[#0F172A]">
          Sign in to inspect this match
        </h1>
        <p className="text-sm text-[#475569]">
          Match details and ownership verification are restricted to the lost and found report owners.
        </p>
        <Link
          href="/auth"
          className="inline-flex rounded-lg bg-[#0F172A] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to Sign In / Demo Workspace
        </Link>
      </div>
    );
  }

  if (!match) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="font-serif text-2xl text-[#0F172A]">
          {error || "Match casefile unavailable."}
        </p>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#B45309]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    );
  }

  const isClaimant = user.uid === match.lostOwnerId;
  const isFinder = user.uid === match.foundOwnerId;
  const currentStepIdx =
    match.status === "rejected"
      ? 2
      : STEP_ORDER.findIndex((s) => s.key === match.status);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      {/* Header & Stepper */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </Link>

          <span className="font-mono text-xs bg-[#F3EFE6] border border-[#E7E2D8] px-3 py-1 rounded-md text-[#0F172A]">
            {match.casePairCode || `CASE-${match.id.slice(0, 6).toUpperCase()}`} •{" "}
            {isFinder ? "Viewing as Finder" : "Viewing as Seeker"}
          </span>
        </div>

        <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#0F172A]">
          Match Comparison &amp; Ownership Verification
        </h1>

        {/* 5-Step Progress Stepper */}
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-4 overflow-x-auto">
          <div className="grid grid-cols-5 min-w-[540px] gap-2">
            {STEP_ORDER.map((step, idx) => {
              const completed = idx <= currentStepIdx;
              const isRejectedHere = match.status === "rejected" && idx === 3;
              return (
                <div key={step.key} className="flex flex-col items-center text-center gap-1.5">
                  <div
                    className={`h-7 w-7 rounded-full flex items-center justify-center text-xs font-mono font-bold ${
                      isRejectedHere
                        ? "bg-[#DC2626] text-white"
                        : completed
                          ? "bg-[#059669] text-white"
                          : "bg-[#F3EFE6] text-[#475569] border border-[#E7E2D8]"
                    }`}
                  >
                    {isRejectedHere ? "!" : idx + 1}
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      completed ? "text-[#0F172A]" : "text-[#475569]"
                    }`}
                  >
                    {isRejectedHere ? "Rejected" : step.label}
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

      {/* Side-by-Side Comparison + Confidence */}
      <section className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-6">
        <ConfidenceMeter
          confidenceScore={match.confidenceScore}
          subScores={match.subScores}
          matchingMode={match.matchingMode}
          explanation={match.explanation}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {lostReport && <CaseCard report={lostReport} />}
          {foundReport && <CaseCard report={foundReport} />}
        </div>
      </section>

      {/* Split Ownership Verification Panel */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Claimant Verification Questions & Form */}
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#B45309]">
                <Lock className="h-3.5 w-3.5" />
                <span>CLAIMANT VERIFICATION</span>
              </span>
              <h2 className="font-serif text-2xl font-semibold text-[#0F172A] mt-0.5">
                Private Ownership Questions
              </h2>
            </div>

            <span className="rounded-md bg-[#F3EFE6] border border-[#E7E2D8] px-2.5 py-1 text-[11px] font-mono text-[#0F172A]">
              AI Advisory Only — Finder Confirms
            </span>
          </div>

          {match.status === "candidate" ? (
            <div className="rounded-xl bg-[#FAF8F5] border border-[#E7E2D8] p-5 space-y-3">
              <p className="text-sm text-[#475569]">
                To protect against fraudulent claims, the finder&apos;s private clues are sealed. Start ownership verification to view safe verification questions.
              </p>
              {isClaimant ? (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleStartVerification()}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer disabled:opacity-60"
                >
                  {busyAction === "request" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  <span>Start Ownership Verification</span>
                </button>
              ) : (
                <p className="text-xs font-mono text-[#B45309]">
                  Waiting for the Seeker (claimant) to initiate verification.
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmitAnswers(e)} className="space-y-4">
              <p className="rounded-lg bg-[#FAF8F5] border border-[#E7E2D8] px-3 py-2 text-xs text-[#475569]">
                Answer what you remember—exact wording isn&apos;t required. Approximate descriptions or leaving an uncertain question blank is okay as long as your answers give enough evidence of ownership.
              </p>
              {match.verificationQuestions.map((question, idx) => (
                <div key={idx} className="space-y-1.5">
                  <label className="block text-sm font-medium text-[#0F172A]">
                    {idx + 1}. {question}
                  </label>
                  <input
                    type="text"
                    disabled={
                      !isClaimant ||
                      match.status === "verified" ||
                      match.status === "recovered"
                    }
                    value={answers[idx] || ""}
                    onChange={(e) => {
                      const next = [...answers];
                      next[idx] = e.target.value;
                      setAnswers(next);
                    }}
                    placeholder="Describe what you recall (or leave blank if unsure)..."
                    className="w-full rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#D97706] focus:outline-none disabled:opacity-75"
                  />
                </div>
              ))}

              {isClaimant &&
                (match.status === "verification_requested" ||
                  match.status === "rejected") && (
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#D97706] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#B45309] cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === "submit" && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    <span>Submit Verification Answers</span>
                  </button>
                )}
            </form>
          )}
        </div>

        {/* Right: Finder Review & Unlocked Handoff */}
        <div className="rounded-xl border border-[#E7E2D8] bg-white p-6 space-y-5">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#059669]">
              <ShieldAlert className="h-3.5 w-3.5" />
              <span>FINDER REVIEW &amp; HAND-OFF GATE</span>
            </span>
            <h2 className="font-serif text-2xl font-semibold text-[#0F172A] mt-0.5">
              Human Confirmation &amp; Recovery
            </h2>
          </div>

          {match.claimantAnswers.length > 0 ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-[#E7E2D8] bg-[#FAF8F5] p-4 space-y-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[#475569]">
                  Submitted Claimant Answers
                </span>
                {match.verificationQuestions.map((q, idx) => (
                  <div key={idx} className="text-sm">
                    <p className="text-xs text-[#475569]">{q}</p>
                    <p className="font-medium text-[#0F172A]">
                      &ldquo;{match.claimantAnswers[idx] || "No response"}&rdquo;
                    </p>
                  </div>
                ))}
              </div>

              {match.advisoryEvaluation && (
                <div className="rounded-lg border border-[#D97706]/30 bg-[#F3EFE6] p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-[#B45309]">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>
                        Advisory Evaluation ({Math.round(match.advisoryEvaluation.score * 100)}%)
                      </span>
                    </span>
                    <span className="text-[11px] font-mono uppercase text-[#0F172A]">
                      {match.advisoryEvaluation.verdict.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-xs text-[#0F172A] leading-relaxed">
                    {match.advisoryEvaluation.summary}
                  </p>
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-[#475569] rounded-lg bg-[#FAF8F5] border border-[#E7E2D8] p-4">
              No claimant answers submitted yet. Once the claimant responds, their answers and an advisory assessment will appear here for the Finder.
            </p>
          )}

          {/* Seeker Waiting Guidance */}
          {isClaimant && match.status === "verification_submitted" && (
            <div className="rounded-lg border border-[#D97706]/30 bg-[#FEF3C7]/50 p-3.5 text-xs text-[#0F172A] leading-relaxed">
              Answers submitted — waiting for the Finder to review and click{" "}
              <strong>Approve Ownership</strong>.{" "}
              <span className="text-[#475569]">
                (Testing both sides? Click <strong>Demo Finder</strong> in the top bar—or sign into the Finder account that posted the Found report—to approve and unlock handoff.)
              </span>
            </div>
          )}

          {/* Finder Manual Approve / Reject Controls */}
          {isFinder && match.status === "verification_submitted" && (
            <div className="space-y-3 pt-2 border-t border-[#E7E2D8]">
              <input
                type="text"
                value={decisionNote}
                onChange={(e) => setDecisionNote(e.target.value)}
                placeholder="Optional note for the claimant..."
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
                  <span>Approve Ownership</span>
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleFinderDecision("reject")}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg border border-[#DC2626] bg-white px-4 py-2.5 text-sm font-semibold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer disabled:opacity-60"
                >
                  {busyAction === "reject" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )}
                  <span>Reject Claim</span>
                </button>
              </div>
            </div>
          )}

          {/* Unlocked Handoff & Mark as Recovered */}
          {match.status === "verified" || match.status === "recovered" ? (
            <div className="rounded-xl border-2 border-[#059669]/40 bg-[#ECFDF5] p-5 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#059669]">
                <Unlock className="h-4 w-4" />
                <span>
                  {match.status === "recovered"
                    ? "Case Closed — Item Recovered"
                    : "Ownership Verified — Handoff Instructions Unlocked"}
                </span>
              </div>
              <p className="text-sm text-[#0F172A] bg-white rounded-lg border border-[#059669]/20 p-3">
                {match.unlockedHandoffInstructions ||
                  "Ownership confirmed. Coordinate safe pickup."}
              </p>

              {match.status === "verified" && (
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
                  <span>Mark as Recovered</span>
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-[#E7E2D8] bg-[#FAF8F5] p-3.5 flex items-center gap-2 text-xs text-[#475569]">
              <Lock className="h-4 w-4 text-[#D97706] shrink-0" />
              <span>
                Handoff contact instructions stay strictly locked until the Finder manually clicks Approve Ownership.
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

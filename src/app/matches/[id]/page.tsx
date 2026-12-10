"use client";

/**
 * @module app/matches/[id]/page
 * Two-party verification & recovery workspace orchestrating stepper state,
 * Claimant Q&A verification, Finder human confirmation, pickup pass unlock, and item comparison.
 */
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, ChevronDown, Loader2, Tag } from "lucide-react";
import { useAuth } from "@/components/layout/AuthProvider";
import { CaseCard } from "@/components/report/CaseCard";
import { ConfidenceMeter } from "@/components/report/ConfidenceMeter";
import { ClaimantVerificationCard } from "@/components/matches/ClaimantVerificationCard";
import { FinderReviewCard } from "@/components/matches/FinderReviewCard";
import { RecoveryPassView } from "@/components/matches/RecoveryPassView";
import { RecoveryStepper } from "@/components/matches/RecoveryStepper";
import { getDemoIdentity, type DemoPersona } from "@/config/demo";
import { SECURITY_LIMITS } from "@/config/limits";
import {
  getMatchBundle,
  markMatchAsRecovered,
  requestOwnershipVerification,
  submitFinderDecision,
  submitVerificationAnswers,
} from "@/services/data-client";
import { getKnownDemoPersonaUid } from "@/services/demo-session";
import type { ItemReport, MatchRecord } from "@/types";

function resolveDemoCounterpartyPersona(
  targetUid: string,
  targetOwnerName: string | undefined,
  knownSeekerUid: string | null,
  knownFinderUid: string | null,
  fallbackPersona: DemoPersona
): DemoPersona | null {
  if (knownSeekerUid && targetUid === knownSeekerUid) return "seeker";
  if (knownFinderUid && targetUid === knownFinderUid) return "finder";
  if (/^Demo\s*A\b/i.test(targetOwnerName || "") || /demo\.seeker/i.test(targetOwnerName || "")) {
    return "seeker";
  }
  if (/^Demo\s*M\b/i.test(targetOwnerName || "") || /demo\.finder/i.test(targetOwnerName || "")) {
    return "finder";
  }
  if (/^Demo\b/i.test(targetOwnerName || "")) {
    return fallbackPersona;
  }
  return null;
}

export default function MatchDetailPage() {
  const params = useParams<{ id: string }>();
  const matchId = params.id;
  const {
    user,
    loading: authLoading,
    isFirebaseMode,
    switchingPersona,
    getCallerSession,
    refreshNotifications,
    enterDemoPersona,
  } = useAuth();

  const [match, setMatch] = useState<MatchRecord | null>(null);
  const [lostReport, setLostReport] = useState<ItemReport | null>(null);
  const [foundReport, setFoundReport] = useState<ItemReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [answers, setAnswers] = useState<string[]>([]);
  const [decisionNote, setDecisionNote] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadBundle = useCallback(async () => {
    const session = getCallerSession();
    if (!session || !matchId) {
      setMatch(null);
      setLostReport(null);
      setFoundReport(null);
      setPermissionDenied(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    setPermissionDenied(false);
    try {
      const bundle = await getMatchBundle(session, matchId);
      if (!bundle) {
        setError("Match not found or you are not part of this item.");
        setMatch(null);
        setLostReport(null);
        setFoundReport(null);
      } else {
        setMatch(bundle.match);
        setLostReport(bundle.lostReport);
        setFoundReport(bundle.foundReport);

        const activeQs =
          bundle.match.verificationQuestions.length > 0
            ? bundle.match.verificationQuestions
            : bundle.foundReport?.verificationQuestions || [];

        setAnswers(
          bundle.match.claimantAnswers.length > 0
            ? bundle.match.claimantAnswers
            : Array(Math.max(1, activeQs.length)).fill("")
        );
      }
    } catch (err) {
      setMatch(null);
      setLostReport(null);
      setFoundReport(null);
      const rawMsg = err instanceof Error ? err.message : "";
      const isPermErr = /permission/i.test(rawMsg);
      setPermissionDenied(isPermErr);
      setError(
        isPermErr
          ? "Your current account is not the Owner or Finder on this match. Only the account that posted the lost item and the account that posted the found item can open this workspace. Switch back to the original account or use your personal login if you created a report while signed in."
          : rawMsg || "Failed to load match."
      );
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
      setFeedback("Answer sent! The finder will confirm and unlock pickup details.");
      void refreshNotifications();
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
      const updated = await submitFinderDecision(session, match, decision, decisionNote);
      setMatch(updated);
      setFeedback(
        decision === "approve"
          ? "Confirmed! Pickup details are now unlocked."
          : "Marked as not a match."
      );
      void refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save your decision.");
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
      void refreshNotifications();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not mark item returned.");
    } finally {
      setBusyAction(null);
    }
  }

  if (authLoading || loading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="w-full px-4 py-16 flex items-center justify-center gap-2 text-sm text-[var(--ofi-stone)]"
      >
        <Loader2
          className="h-5 w-5 animate-spin text-[var(--ofi-primary-ink)]"
          aria-hidden="true"
        />
        <span>Loading match...</span>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-serif text-3xl font-medium text-[var(--ofi-ink)]">
          Sign in to view this match
        </h1>
        <p className="text-sm text-[var(--ofi-stone)]">
          Sign in to answer the security question or confirm ownership.
        </p>
        <Link href="/auth" className="ofi-btn-primary">
          Sign in / Demo mode
        </Link>
      </div>
    );
  }

  if (!match) {
    const alternatePersona = user.demoPersona === "finder" ? "seeker" : "finder";
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <h1 className="font-serif text-2xl sm:text-3xl font-medium text-[var(--ofi-ink)]">
          {permissionDenied ? "Access restricted for this account" : "Match unavailable."}
        </h1>
        {error && (
          <div role="alert" className="ofi-alert-error text-left text-sm leading-relaxed">
            {error}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          {user.isDemo && permissionDenied && (
            <button
              type="button"
              disabled={switchingPersona !== null}
              onClick={() => void enterDemoPersona(alternatePersona)}
              className="ofi-btn-primary text-xs px-4"
            >
              {switchingPersona !== null && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {alternatePersona === "seeker"
                  ? "Switch back to Owner (Alex)"
                  : "Switch to Finder (Maya)"}
              </span>
            </button>
          )}
          <Link href="/auth" className="ofi-btn-secondary text-xs px-4">
            Sign in with another account
          </Link>
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--ofi-secondary-ink)] hover:underline px-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to dashboard</span>
          </Link>
        </div>
      </div>
    );
  }

  const isClaimant = user.uid === match.lostOwnerId;
  const isFinder = user.uid === match.foundOwnerId;
  const activeRole: "finder" | "claimant" | "none" =
    isFinder && isClaimant
      ? user.demoPersona === "finder"
        ? "finder"
        : "claimant"
      : isFinder
        ? "finder"
        : isClaimant
          ? "claimant"
          : "none";

  const knownFinderUid = getKnownDemoPersonaUid("finder", isFirebaseMode);
  const knownSeekerUid = getKnownDemoPersonaUid("seeker", isFirebaseMode);

  const foundCounterpartyPersona = user.isDemo
    ? resolveDemoCounterpartyPersona(
        match.foundOwnerId,
        foundReport?.ownerName,
        knownSeekerUid,
        knownFinderUid,
        "finder"
      )
    : null;
  const lostCounterpartyPersona = user.isDemo
    ? resolveDemoCounterpartyPersona(
        match.lostOwnerId,
        lostReport?.ownerName,
        knownSeekerUid,
        knownFinderUid,
        "seeker"
      )
    : null;

  const canSwitchToFinder = Boolean(
    user.isDemo && foundCounterpartyPersona && match.foundOwnerId !== user.uid
  );
  const canSwitchToOwner = Boolean(
    user.isDemo && lostCounterpartyPersona && match.lostOwnerId !== user.uid
  );
  const finderTargetLabel = foundCounterpartyPersona
    ? getDemoIdentity(foundCounterpartyPersona).displayName
    : undefined;
  const ownerTargetLabel = lostCounterpartyPersona
    ? getDemoIdentity(lostCounterpartyPersona).displayName
    : undefined;

  const attemptsUsed = Number(match.verificationAttempts || 0);
  const attemptsRemaining = Math.max(
    0,
    SECURITY_LIMITS.maxVerificationAttempts - attemptsUsed
  );
  const itemTitle = foundReport?.title || lostReport?.title || "Potential Match";
  const thumbUrl = foundReport?.imageUrl || lostReport?.imageUrl || null;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 lg:py-10 space-y-8">
      <RecoveryStepper
        match={match}
        isFinder={activeRole === "finder"}
        isClaimant={activeRole === "claimant"}
        isDemoUser={user.isDemo}
        canSwitchCounterparty={
          activeRole === "finder" ? canSwitchToOwner : canSwitchToFinder
        }
        counterpartyPersona={
          activeRole === "finder" ? lostCounterpartyPersona : foundCounterpartyPersona
        }
        counterpartyAccountLabel={
          activeRole === "finder" ? ownerTargetLabel : finderTargetLabel
        }
        counterpartyOwnerName={
          activeRole === "finder" ? lostReport?.ownerName : foundReport?.ownerName
        }
        switchingPersona={switchingPersona}
        onSwitchPersona={enterDemoPersona}
      />

      {error && (
        <div role="alert" className="ofi-alert-error">
          {error}
        </div>
      )}
      {feedback && (
        <div role="status" aria-live="polite" className="ofi-alert-success font-medium">
          {feedback}
        </div>
      )}

      {match.status === "verified" || match.status === "recovered" ? (
        <RecoveryPassView
          match={match}
          itemTitle={itemTitle}
          thumbUrl={thumbUrl}
          foundReport={foundReport}
          busyAction={busyAction}
          onMarkRecovered={handleMarkRecovered}
        />
      ) : (
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="font-serif text-[30px] lg:text-[38px] font-medium tracking-tight text-[var(--ofi-ink)] leading-[1.15]">
              {activeRole === "finder"
                ? match.status === "verification_submitted"
                  ? "Confirm if this is their item."
                  : "Awaiting owner verification."
                : activeRole === "claimant"
                  ? match.status === "verification_submitted"
                    ? "Answers received!"
                    : "Verify that this item is yours."
                  : "Match verification restricted."}
            </h1>
            <p className="text-sm text-[var(--ofi-stone)] max-w-prose">
              {activeRole === "finder"
                ? "Compare the owner's answers below. Only you decide whether to share pickup instructions."
                : activeRole === "claimant"
                  ? "Your answers stay private between you and the finder."
                  : "Only participants listed on this match may review or answer verification prompts."}
            </p>
          </div>

          <article
            aria-label="Matched item summary"
            className="ofi-card-muted p-4 flex items-center gap-4"
          >
            {thumbUrl ? (
              <img
                src={thumbUrl}
                alt={itemTitle}
                className="w-20 h-16 object-cover rounded-[6px] border border-[var(--ofi-border)] shrink-0"
              />
            ) : (
              <div className="w-20 h-16 rounded-[6px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] flex items-center justify-center text-[var(--ofi-stone)] shrink-0">
                <Tag className="h-5 w-5" aria-hidden="true" />
              </div>
            )}
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-base font-semibold text-[var(--ofi-ink)] truncate">
                {itemTitle}
              </h2>
              <p className="text-xs text-[var(--ofi-stone)] tabular-nums">
                {foundReport?.locationArea || lostReport?.locationArea} ·{" "}
                {Math.round(match.confidenceScore * 100)}% AI match
              </p>
            </div>
          </article>

          <section
            aria-label="Ownership verification workflow"
            className="ofi-card p-6 lg:p-8 space-y-5"
          >
            {activeRole === "claimant" ? (
              <ClaimantVerificationCard
                status={match.status}
                activeQuestions={activeQuestions}
                answers={answers}
                attemptsUsed={attemptsUsed}
                attemptsRemaining={attemptsRemaining}
                busyAction={busyAction}
                isDemoUser={user.isDemo}
                canSwitchToFinder={canSwitchToFinder}
                finderAccountLabel={finderTargetLabel}
                finderOwnerName={foundReport?.ownerName}
                switchingPersona={switchingPersona}
                onAnswerChange={(idx, val) => {
                  const next = [...answers];
                  next[idx] = val;
                  setAnswers(next);
                }}
                onSubmit={handleSubmitAnswers}
                onSwitchToFinder={() =>
                  foundCounterpartyPersona
                    ? enterDemoPersona(foundCounterpartyPersona)
                    : Promise.resolve()
                }
              />
            ) : activeRole === "finder" ? (
              <FinderReviewCard
                match={match}
                decisionNote={decisionNote}
                busyAction={busyAction}
                isDemoUser={user.isDemo}
                canSwitchToOwner={canSwitchToOwner}
                ownerAccountLabel={ownerTargetLabel}
                ownerDisplayName={lostReport?.ownerName}
                switchingPersona={switchingPersona}
                onDecisionNoteChange={setDecisionNote}
                onDecision={handleFinderDecision}
                onSwitchToOwner={() =>
                  lostCounterpartyPersona
                    ? enterDemoPersona(lostCounterpartyPersona)
                    : Promise.resolve()
                }
              />
            ) : null}
          </section>
        </div>
      )}

      <section
        aria-labelledby="match-analysis-heading"
        className="ofi-card p-6 space-y-5"
      >
        <h2 id="match-analysis-heading" className="sr-only">
          AI match score analysis and post comparison
        </h2>
        <ConfidenceMeter
          confidenceScore={match.confidenceScore}
          subScores={match.subScores}
          matchingMode={match.matchingMode}
          explanation={match.explanation}
        />

        <details className="space-y-4">
          <summary className="cursor-pointer text-xs font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)] flex items-center justify-between list-none pt-3 border-t border-[var(--ofi-border)]">
            <span>Compare lost &amp; found posts</span>
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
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

"use client";

/**
 * @module components/matches/ClaimantVerificationCard
 * Claimant-facing interactive verification form enforcing remaining attempts UI
 * and handling verification-submitted waiting state cleanly.
 */
import React from "react";
import Link from "next/link";
import { Lock } from "lucide-react";
import { SECURITY_LIMITS } from "@/config/limits";
import { PromptInputBox } from "@/components/ui/ai-prompt-box";

interface ClaimantVerificationCardProps {
  status: string;
  activeQuestions: string[];
  answers: string[];
  attemptsUsed: number;
  attemptsRemaining: number;
  busyAction: string | null;
  finderOwnerName?: string;
  onAnswerChange: (index: number, value: string) => void;
  onSubmit: (e?: React.FormEvent, explicitAnswers?: string[]) => Promise<void>;
}

export function ClaimantVerificationCard({
  status,
  activeQuestions,
  answers,
  attemptsUsed,
  attemptsRemaining,
  busyAction,
  finderOwnerName,
  onAnswerChange,
  onSubmit,
}: ClaimantVerificationCardProps) {
  const [stepIndex, setStepIndex] = React.useState(0);
  const [sentReplies, setSentReplies] = React.useState<string[]>([]);

  React.useEffect(() => {
    setStepIndex(0);
    setSentReplies([]);
  }, [activeQuestions.length, status]);

  if (status === "verification_submitted") {
    return (
      <div className="space-y-4">
        <h2 className="font-serif text-2xl font-medium text-[var(--ofi-ink)]">
          Waiting for confirmation from the poster
        </h2>
        <p className="text-sm text-[var(--ofi-stone)]">
          Your approximate answers have been sent safely. Automatic approval is
          turned off for safety—pickup details only unlock after{" "}
          <strong className="text-[var(--ofi-ink)]">
            {finderOwnerName || "the poster"}
          </strong>{" "}
          reviews your answers and clicks Confirm.
        </p>
        <div className="rounded-[8px] border border-[var(--ofi-border)] bg-[var(--ofi-oat-low)] p-3.5 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--ofi-stone)]">
            Listed by:{" "}
            <strong className="text-[var(--ofi-ink)]">
              {finderOwnerName || "Listing poster"}
            </strong>
          </p>
          <Link href="/dashboard" className="ofi-btn-secondary text-xs px-3.5">
            Back to dashboard
          </Link>
        </div>
      </div>
    );
  }

  const isLocked = attemptsUsed >= SECURITY_LIMITS.maxVerificationAttempts;
  const totalQuestions = activeQuestions.length;
  const currentQuestionIdx = Math.min(stepIndex, Math.max(0, totalQuestions - 1));

  function handleChatSend(rawMessage: string) {
    if (isLocked || busyAction !== null) return;
    const clean = rawMessage
      .replace(/^\[(Search|Think|Canvas):\s*([\s\S]*)\]$/, "$2")
      .trim();
    if (!clean) return;

    const nextAnswers = [...answers];
    nextAnswers[currentQuestionIdx] = clean;
    onAnswerChange(currentQuestionIdx, clean);

    const updatedReplies = [...sentReplies];
    updatedReplies[currentQuestionIdx] = clean;
    setSentReplies(updatedReplies);

    if (currentQuestionIdx + 1 < totalQuestions) {
      setStepIndex(currentQuestionIdx + 1);
      return;
    }

    void onSubmit(undefined, nextAnswers);
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ofi-primary-ink)]">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Ownership verification chat</span>
        </span>
        <div className="flex items-center gap-2">
          {attemptsUsed > 0 && (
            <span className="rounded-full bg-[var(--ofi-warning-container)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-warning-ink)] tabular-nums">
              {attemptsRemaining} attempt{attemptsRemaining === 1 ? "" : "s"} left
            </span>
          )}
          <span className="rounded-full bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ofi-stone)]">
            Approximate answers accepted
          </span>
        </div>
      </div>

      <p className="text-xs text-[var(--ofi-stone)] bg-[var(--ofi-oat-low)] border border-[var(--ofi-border)] rounded-[6px] px-3 py-2">
        Answer the finder&apos;s questions right in this chat—exact wording or
        spelling is not required. The finder reviews your replies manually (no
        automatic approval).
      </p>

      <div
        role="log"
        aria-label="Verification conversation"
        className="rounded-[10px] border border-[var(--ofi-border)] bg-[var(--ofi-bg)] p-3.5 space-y-3 max-h-72 overflow-y-auto"
      >
        {activeQuestions.slice(0, currentQuestionIdx + 1).map((question, idx) => (
          <React.Fragment key={idx}>
            <div className="flex justify-start">
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-3.5 py-2.5 text-xs sm:text-sm space-y-0.5">
                <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--ofi-primary-ink)]">
                  Question {idx + 1} of {totalQuestions}
                </span>
                <p className="text-[var(--ofi-ink)] leading-relaxed m-0">
                  {question}
                </p>
              </div>
            </div>

            {sentReplies[idx] && (
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-tr-sm bg-[var(--ofi-primary)] text-white px-3.5 py-2.5 text-xs sm:text-sm space-y-0.5">
                  <span className="block text-[10px] font-mono uppercase tracking-wider text-white/80">
                    Your reply
                  </span>
                  <p className="leading-relaxed m-0">{sentReplies[idx]}</p>
                </div>
              </div>
            )}
          </React.Fragment>
        ))}
      </div>

      {isLocked ? (
        <div role="alert" className="ofi-alert-error text-xs">
          Maximum {SECURITY_LIMITS.maxVerificationAttempts} verification attempts
          reached for this match.
        </div>
      ) : (
        <div className="space-y-3">
          <PromptInputBox
            allowImageUpload={false}
            onSend={handleChatSend}
            isLoading={busyAction === "submit"}
            placeholder={
              totalQuestions > 1
                ? `Reply to question ${currentQuestionIdx + 1} of ${totalQuestions} (approximate is fine)...`
                : "Type your approximate answer and press Enter..."
            }
          />
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/dashboard"
              className="inline-flex items-center min-h-[36px] text-xs font-medium text-[var(--ofi-stone)] hover:text-[var(--ofi-ink)]"
            >
              Not my item · Back to dashboard
            </Link>
            {sentReplies.length > 0 && currentQuestionIdx > 0 && (
              <button
                type="button"
                onClick={() => {
                  setStepIndex(0);
                  setSentReplies([]);
                }}
                className="text-xs font-medium text-[var(--ofi-secondary-ink)] hover:underline cursor-pointer"
              >
                Restart answers
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

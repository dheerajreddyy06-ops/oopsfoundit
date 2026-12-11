"use client";

/**
 * @module components/chat/LostAndFoundChatbot
 * Full end-to-end Lost & Found Detective chatbot powered by PromptInputBox and /api/chat.
 * Supports multi-turn conversation, photo identification, inline Lost & Found report
 * registration, and in-chat Owner recovery verification without auto-approval.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Lock, RotateCcw, X } from "lucide-react";
import { AttachPhotoToItemBox } from "@/components/chat/AttachPhotoToItemBox";
import {
  buildAttributesForDraft,
  CHAT_QUICK_PROMPTS,
  INITIAL_CHAT_MESSAGE,
  rankMatchingReports,
  type ActiveVerificationState,
  type ChatApiResponse,
  type ChatMessage,
} from "@/components/chat/chat-helpers";
import {
  ChatImageAnalysisCard,
  ChatMatchedListingsCard,
  ChatVerificationCard,
} from "@/components/chat/ChatMessageCards";
import { ChatPublishPanel } from "@/components/chat/ChatPublishPanel";
import { useAuth } from "@/components/layout/AuthProvider";
import { PromptInputBox } from "@/components/ui/ai-prompt-box";
import { API_ENDPOINTS } from "@/config/limits";
import {
  claimFoundReportDirectly,
  getMatchBundle,
  markMatchAsRecovered,
  requestOwnershipVerification,
  submitFinderDecision,
  submitVerificationAnswers,
} from "@/services/data-client";
import type { ExtractedAttributes, ItemReport, MatchRecord } from "@/types";
import { prepareUploadImageFile } from "@/utils/image-client";
import { compareReportsByLatestListing } from "@/utils/validation";

interface LostAndFoundChatbotProps {
  reports: ItemReport[];
  onReportCreated?: (report: ItemReport) => void;
  onReportUpdated?: (
    reportId: string,
    imageUrl: string,
    extractedAttributes?: ExtractedAttributes
  ) => void;
  onReportsRemoved?: (reportIds: string[]) => void;
}

export function LostAndFoundChatbot({
  reports,
  onReportCreated,
  onReportUpdated,
  onReportsRemoved,
}: LostAndFoundChatbotProps) {
  const {
    user,
    demoWorkspaceEnabled,
    enterDemoPersona,
    getCallerSession,
    refreshNotifications,
  } = useAuth();

  const [messages, setMessages] = useState<ChatMessage[]>([INITIAL_CHAT_MESSAGE]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeVerification, setActiveVerification] =
    useState<ActiveVerificationState | null>(null);
  const [checkingMatchId, setCheckingMatchId] = useState<string | null>(null);

  const logRef = useRef<HTMLDivElement | null>(null);
  const interactionCountRef = useRef(0);
  const pendingRecoveryRef = useRef<{
    report: ItemReport;
    contextNote: string;
    locationHint: string;
  } | null>(null);

  useEffect(() => {
    if (interactionCountRef.current === 0) return;
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, isLoading, activeVerification]);

  const startRecoveryWithSession = useCallback(
    async (foundReport: ItemReport, contextNote: string, locationHint: string) => {
      const session = getCallerSession();
      if (!session) return;

      interactionCountRef.current += 1;
      setIsLoading(true);
      try {
        const { match } = await claimFoundReportDirectly(session, foundReport, {
          description:
            contextNote || `Claiming ${foundReport.title} via Detective chat.`,
          locationArea: locationHint || "Approximate / Not sure",
          locationLandmark: "",
        });
        const updated = await requestOwnershipVerification(
          session,
          match,
          foundReport
        );
        await refreshNotifications().catch(() => {});

        const questions =
          updated.verificationQuestions.length > 0
            ? updated.verificationQuestions
            : [
                `Describe one non-public identifying detail on this ${foundReport.title}.`,
              ];

        setActiveVerification({
          match: updated,
          foundReport,
          questions,
          answers: [],
          currentQuestionIndex: 0,
        });

        setMessages((prev) => [
          ...prev,
          {
            id: `verify-q-${Date.now()}`,
            role: "assistant",
            text: `Started private recovery for "${foundReport.title}" (${updated.casePairCode}). Reply in the chat box below with your approximate answer — exact wording is not needed.\n\nQuestion 1 of ${questions.length}: ${questions[0]}`,
          },
        ]);
      } catch (err) {
        setMessages((prev) => [
          ...prev,
          {
            id: `verify-err-${Date.now()}`,
            role: "assistant",
            text:
              err instanceof Error
                ? err.message
                : "Could not start recovery verification.",
            isError: true,
          },
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [getCallerSession, refreshNotifications]
  );

  useEffect(() => {
    if (!pendingRecoveryRef.current || !user) return;
    if (!getCallerSession()) return;
    const pending = pendingRecoveryRef.current;
    pendingRecoveryRef.current = null;
    void startRecoveryWithSession(
      pending.report,
      pending.contextNote,
      pending.locationHint
    );
  }, [getCallerSession, startRecoveryWithSession, user]);

  const handleStartRecovery = async (
    foundReport: ItemReport,
    contextNote = "",
    locationHint = ""
  ) => {
    if (isLoading) return;
    if (!user) {
      if (!demoWorkspaceEnabled) {
        setMessages((prev) => [
          ...prev,
          {
            id: `auth-req-${Date.now()}`,
            role: "assistant",
            text: "Sign in first on the Sign in page so the finder knows who is requesting ownership.",
          },
        ]);
        return;
      }
      pendingRecoveryRef.current = { report: foundReport, contextNote, locationHint };
      setIsLoading(true);
      try {
        await enterDemoPersona("seeker");
      } catch (err) {
        pendingRecoveryRef.current = null;
        setIsLoading(false);
        setMessages((prev) => [
          ...prev,
          {
            id: `auth-err-${Date.now()}`,
            role: "assistant",
            text:
              err instanceof Error ? err.message : "Could not start demo session.",
            isError: true,
          },
        ]);
      }
      return;
    }

    await startRecoveryWithSession(foundReport, contextNote, locationHint);
  };

  const handleVerificationReply = async (answerText: string) => {
    if (!activeVerification || isLoading) return;
    const session = getCallerSession();
    if (!session) {
      setMessages((prev) => [
        ...prev,
        {
          id: `sess-err-${Date.now()}`,
          role: "assistant",
          text: "Your session expired. Sign in again to submit verification answers.",
          isError: true,
        },
      ]);
      setActiveVerification(null);
      return;
    }

    interactionCountRef.current += 1;
    const nextAnswers = [...activeVerification.answers, answerText];
    setMessages((prev) => [
      ...prev,
      { id: `user-ans-${Date.now()}`, role: "user", text: answerText },
    ]);

    const nextIndex = activeVerification.currentQuestionIndex + 1;
    if (nextIndex < activeVerification.questions.length) {
      setActiveVerification({
        ...activeVerification,
        answers: nextAnswers,
        currentQuestionIndex: nextIndex,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `next-q-${Date.now()}`,
          role: "assistant",
          text: `Got it. Question ${nextIndex + 1} of ${activeVerification.questions.length}: ${activeVerification.questions[nextIndex]}`,
        },
      ]);
      return;
    }

    const { match, foundReport } = activeVerification;
    setActiveVerification(null);
    setIsLoading(true);
    try {
      const updated = await submitVerificationAnswers(
        session,
        match,
        foundReport,
        nextAnswers
      );
      await refreshNotifications().catch(() => {});

      const verdictLabel =
        updated.advisoryEvaluation?.verdict === "likely_owner"
          ? "Likely owner"
          : updated.advisoryEvaluation?.verdict === "unlikely"
            ? "Needs careful review"
            : "Needs review";

      const submittedText =
        foundReport.ownerId === session.uid
          ? `Your answers were submitted for "${foundReport.title}" (${updated.casePairCode}). Advisory signal: ${verdictLabel}. Click Confirm & Unlock Pickup below to confirm ownership and reveal pickup instructions.`
          : `Your answers were submitted privately for "${foundReport.title}" (${updated.casePairCode}). Advisory signal: ${verdictLabel}. No automatic approval happens—only the human poster can confirm ownership and unlock pickup instructions.`;

      setMessages((prev) => [
        ...prev,
        {
          id: `submitted-${Date.now()}`,
          role: "assistant",
          text: submittedText,
          verificationMatch: updated,
          verificationFoundReport: foundReport,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `submit-err-${Date.now()}`,
          role: "assistant",
          text:
            err instanceof Error
              ? err.message
              : "Could not submit your verification answers.",
          isError: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCheckPickupStatus = async (msgId: string, matchId: string) => {
    const session = getCallerSession();
    if (!session) return;
    setCheckingMatchId(msgId);
    try {
      const bundle = await getMatchBundle(session, matchId);
      if (!bundle) return;
      const m = bundle.match;
      const statusNote =
        m.status === "verified"
          ? "Finder manually confirmed ownership! Pickup instructions unlocked below."
          : m.status === "recovered"
            ? "Item marked as safely returned."
            : m.status === "rejected"
              ? m.finderDecisionNote || "Finder declined the verification claim."
              : "Still awaiting manual review by the finder.";

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === msgId ? { ...msg, verificationMatch: m, statusNote } : msg
        )
      );
    } finally {
      setCheckingMatchId(null);
    }
  };

  const handleConfirmInChat = async (msgId: string, match: MatchRecord) => {
    const session = getCallerSession();
    if (!session) return;
    setCheckingMatchId(msgId);
    try {
      const updated = await submitFinderDecision(session, match, "approve");
      await refreshNotifications().catch(() => {});
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === msgId
            ? {
                ...msg,
                verificationMatch: updated,
                statusNote:
                  "Ownership confirmed! Pickup instructions unlocked below.",
              }
            : msg
        )
      );
    } catch (err) {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === msgId
            ? {
                ...msg,
                statusNote:
                  err instanceof Error ? err.message : "Could not confirm ownership.",
              }
            : msg
        )
      );
    } finally {
      setCheckingMatchId(null);
    }
  };

  const handleMarkReturned = async (msgId: string, match: MatchRecord) => {
    const session = getCallerSession();
    if (!session) return;
    setCheckingMatchId(msgId);
    try {
      const updated = await markMatchAsRecovered(session, match);
      onReportsRemoved?.([match.lostReportId, match.foundReportId]);
      await refreshNotifications().catch(() => {});
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === msgId
            ? {
                ...msg,
                verificationMatch: updated,
                statusNote:
                  "Marked as returned and automatically removed from public listings.",
              }
            : msg
        )
      );
    } finally {
      setCheckingMatchId(null);
    }
  };

  const handleSend = async (rawMessage: string, files?: File[]) => {
    if (isLoading) return;

    const cleanMessage = rawMessage.trim();
    const attachedFile = files?.[0] || null;

    if (activeVerification && cleanMessage && !attachedFile) {
      await handleVerificationReply(cleanMessage);
      return;
    }

    if (!cleanMessage && !attachedFile) return;

    interactionCountRef.current += 1;
    setIsLoading(true);

    let encodedImage:
      | { previewUrl: string; base64Data: string; mimeType: string; uploadFile: File }
      | undefined;

    if (attachedFile) {
      try {
        encodedImage = await prepareUploadImageFile(attachedFile);
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : "Could not read attached photo.";
        setMessages((prev) => [
          ...prev,
          { id: `err-${Date.now()}`, role: "assistant", text: errMsg, isError: true },
        ]);
        setIsLoading(false);
        return;
      }
    }

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      text: cleanMessage || "Attached a photo for identification.",
      imagePreview: encodedImage?.previewUrl,
    };

    const nextHistory = messages
      .filter((m) => !m.isError)
      .slice(-6)
      .map((m) => ({ role: m.role, text: m.text }));

    setMessages((prev) => [...prev, userMsg]);

    try {
      const recentCatalog = [...reports]
        .sort(compareReportsByLatestListing)
        .slice(0, 12)
        .map((r) => ({
          id: r.id,
          type: r.type,
          title: r.title,
          category: r.category,
          locationArea: r.locationArea,
        }));

      const res = await fetch(API_ENDPOINTS.chat, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: cleanMessage,
          history: nextHistory,
          base64Data: encodedImage?.base64Data,
          mimeType: encodedImage?.mimeType,
          recentCatalog,
        }),
      });

      const data = (await res.json()) as ChatApiResponse;
      if (!res.ok || data.error) {
        throw new Error(data.error || "Detective chat could not respond right now.");
      }

      const matchedReports = rankMatchingReports(reports, data, cleanMessage);

      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: "assistant",
          text: data.reply,
          imagePreview: encodedImage?.previewUrl,
          imageAnalysis: data.imageAnalysis || null,
          attachedFile: encodedImage?.uploadFile || null,
          intent: data.intent,
          extracted: data.extracted,
          userSourceText: cleanMessage,
          matchedReports,
        },
      ]);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Detective chat could not respond. Please try again.";
      setMessages((prev) => [
        ...prev,
        { id: `err-${Date.now()}`, role: "assistant", text: msg, isError: true },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleReset = () => {
    setActiveVerification(null);
    setMessages([INITIAL_CHAT_MESSAGE]);
  };

  const showQuickPrompts = messages.length === 1 && !isLoading;

  return (
    <section
      aria-label="Lost and Found Detective AI Chatbot"
      className="ofi-card-muted p-4 sm:p-5 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--ofi-border)]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="h-8 w-8 rounded-full bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] flex items-center justify-center shrink-0">
            <Bot className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-serif text-base font-medium text-[var(--ofi-ink)] leading-tight truncate">
              Detective Assistant
            </h2>
            <p className="text-[11px] text-[var(--ofi-stone)] truncate">
              Report Lost or Found items · Verify &amp; recover in chat
            </p>
          </div>
        </div>
        {messages.length > 1 && (
          <button
            type="button"
            onClick={handleReset}
            title="Start a new chat"
            className="inline-flex items-center gap-1 rounded-[4px] border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--ofi-ink)] hover:bg-[var(--ofi-oat-low)] transition-colors"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>New chat</span>
          </button>
        )}
      </div>

      <div
        ref={logRef}
        role="log"
        aria-live="polite"
        aria-label="Detective chat messages"
        className="flex flex-col gap-3 min-h-[16rem] max-h-[28rem] overflow-y-auto pr-1"
      >
        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const imgSummary = msg.imageAnalysis;
          const showPublishPanel =
            !isUser &&
            !msg.isError &&
            (msg.intent === "lost" || msg.intent === "found" || Boolean(imgSummary));

          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-2 ${isUser ? "items-end" : "items-start"}`}
            >
              <div
                className={`max-w-[95%] w-fit rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  isUser
                    ? "bg-[var(--ofi-primary-container)] text-[var(--ofi-primary-ink)] border border-[var(--ofi-border)]"
                    : msg.isError
                      ? "bg-[var(--ofi-error-container)] text-[var(--ofi-error-ink)] border border-[var(--ofi-error-ink)]/30"
                      : "bg-[var(--ofi-surface)] text-[var(--ofi-ink)] border border-[var(--ofi-border)]"
                }`}
              >
                {msg.imagePreview && (
                  <img
                    src={msg.imagePreview}
                    alt="Uploaded item in chat"
                    className="mb-2 max-h-36 w-auto rounded-lg object-cover border border-[var(--ofi-border)]"
                  />
                )}
                <p className="whitespace-pre-line">{msg.text}</p>

                {imgSummary && <ChatImageAnalysisCard analysis={imgSummary} />}

                {msg.verificationMatch && (
                  <ChatVerificationCard
                    match={msg.verificationMatch}
                    statusNote={msg.statusNote}
                    currentUid={user?.uid}
                    busy={checkingMatchId === msg.id}
                    onMarkReturned={(m) => handleMarkReturned(msg.id, m)}
                    onConfirmOwnership={(m) => handleConfirmInChat(msg.id, m)}
                    onCheckStatus={(matchId) => handleCheckPickupStatus(msg.id, matchId)}
                  />
                )}

                {msg.matchedReports && msg.matchedReports.length > 0 && (
                  <ChatMatchedListingsCard
                    reports={msg.matchedReports}
                    extracted={msg.extracted}
                    userSourceText={msg.userSourceText}
                    onStartRecovery={handleStartRecovery}
                  />
                )}

                {!isUser && msg.attachedFile && user && (
                  <AttachPhotoToItemBox
                    ownedReports={reports.filter((r) => r.ownerId === user.uid)}
                    photoFile={msg.attachedFile}
                    extractedAttributes={imgSummary?.attributes}
                    onAttached={(targetId, imageUrl, extractedAttrs) => {
                      onReportUpdated?.(targetId, imageUrl, extractedAttrs);
                    }}
                  />
                )}

                {showPublishPanel && (
                  <ChatPublishPanel
                    defaultType={msg.intent === "found" ? "found" : "lost"}
                    initialTitle={
                      msg.extracted?.title || imgSummary?.suggestedTitle || ""
                    }
                    initialCategory={
                      msg.extracted?.category && msg.extracted.category !== "Other"
                        ? msg.extracted.category
                        : imgSummary?.suggestedCategory || "Other"
                    }
                    initialDescription={
                      msg.extracted?.description ||
                      imgSummary?.suggestedDescription ||
                      msg.userSourceText ||
                      ""
                    }
                    initialLocationArea={msg.extracted?.locationArea || ""}
                    initialSuggestedQuestion={msg.extracted?.suggestedQuestion}
                    attributes={buildAttributesForDraft(msg.extracted, imgSummary)}
                    attachedFile={msg.attachedFile}
                    initialPreviewUrl={msg.imagePreview}
                    onPublished={(createdReport, createdMatchesCount) => {
                      onReportCreated?.(createdReport);
                      setMessages((prev) => [
                        ...prev,
                        {
                          id: `pub-note-${Date.now()}`,
                          role: "assistant",
                          text:
                            createdReport.type === "found"
                              ? `Published Found report "${createdReport.title}" (${createdReport.caseNumber}) with encrypted verification clues. It is now visible on the Browse and Recent Items pages (${createdMatchesCount} match scan result${createdMatchesCount === 1 ? "" : "s"}).`
                              : `Published Lost report "${createdReport.title}" (${createdReport.caseNumber}). It is now visible immediately on the Recent Items and Browse pages!`,
                        },
                      ]);
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}

        {showQuickPrompts && (
          <div className="flex flex-wrap gap-2 pt-1">
            {CHAT_QUICK_PROMPTS.map((chip) => (
              <button
                key={chip.label}
                type="button"
                onClick={() => handleSend(chip.prompt)}
                className="rounded-full border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-3 py-1.5 text-xs font-medium text-[var(--ofi-ink)] hover:bg-[var(--ofi-oat-low)] transition-colors"
              >
                {chip.label}
              </button>
            ))}
          </div>
        )}

        {isLoading && (
          <div
            role="status"
            aria-label="Detective is thinking"
            className="self-start rounded-xl border border-[var(--ofi-border)] bg-[var(--ofi-surface)] px-3.5 py-2 text-xs text-[var(--ofi-stone)]"
          >
            Analyzing details and checking community listings...
          </div>
        )}
      </div>

      {activeVerification && (
        <div className="rounded-lg border border-[var(--ofi-primary-ink)]/30 bg-[var(--ofi-primary-container)] px-3 py-2 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[var(--ofi-primary-ink)] min-w-0">
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate font-medium">
              Answering Q{activeVerification.currentQuestionIndex + 1}/
              {activeVerification.questions.length} for{" "}
              {activeVerification.foundReport.title}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setActiveVerification(null)}
            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--ofi-primary-ink)] hover:underline shrink-0"
          >
            <X className="h-3 w-3" aria-hidden="true" />
            <span>Cancel check</span>
          </button>
        </div>
      )}

      <PromptInputBox
        isLoading={isLoading}
        placeholder={
          activeVerification
            ? `Type your approximate answer for Question ${activeVerification.currentQuestionIndex + 1}...`
            : "Describe what you lost or found, recover an item, or attach a photo..."
        }
        onSend={handleSend}
      />

      <p className="text-[11px] text-[var(--ofi-stone)] flex items-center justify-between gap-2">
        <span>Approximate answers accepted · No auto-approval</span>
        <span className="font-mono text-[var(--ofi-primary-ink)] font-medium shrink-0">
          {reports.length} listed
        </span>
      </p>
    </section>
  );
}

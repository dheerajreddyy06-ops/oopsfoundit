/**
 * @module components/chat/chat-helpers
 * Shared domain types, initial prompts, attribute builders, and token-based
 * catalog ranking helpers powering the Detective Assistant chatbot.
 */
import { FIELD_LIMITS } from "@/config/limits";
import type {
  ExtractedAttributes,
  ItemCategory,
  ItemReport,
  MatchRecord,
} from "@/types";
import { computeTokenSimilarity } from "@/utils/scoring";
import { compareReportsByLatestListing } from "@/utils/validation";

export interface ChatExtractedDraft {
  title: string;
  category: ItemCategory;
  description: string;
  locationArea: string;
  colors: string[];
  missingFields: string[];
  suggestedQuestion?: string;
}

export interface ChatImageAnalysis {
  suggestedTitle: string;
  suggestedCategory: ItemCategory;
  suggestedDescription: string;
  attributes: ExtractedAttributes;
  fallbackReason?: string;
}

export interface ChatApiResponse {
  intent: "lost" | "found" | "recover" | "search" | "question";
  reply: string;
  extracted: ChatExtractedDraft;
  searchKeywords: string;
  matchedIds: string[];
  mode: "gemini-ai" | "deterministic-fallback";
  imageAnalysis?: ChatImageAnalysis | null;
  error?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  imagePreview?: string;
  attachedFile?: File | null;
  imageAnalysis?: ChatImageAnalysis | null;
  intent?: ChatApiResponse["intent"];
  extracted?: ChatExtractedDraft;
  userSourceText?: string;
  matchedReports?: ItemReport[];
  verificationMatch?: MatchRecord;
  verificationFoundReport?: ItemReport;
  statusNote?: string;
  isError?: boolean;
}

export interface ActiveVerificationState {
  match: MatchRecord;
  foundReport: ItemReport;
  questions: string[];
  answers: string[];
  currentQuestionIndex: number;
}

export const INITIAL_CHAT_MESSAGE: ChatMessage = {
  id: "detective-welcome",
  role: "assistant",
  text: "Hi! Anyone can list a lost or found item with 2+ secret questions, and anyone who lost it can answer those questions right here to recover it—no account switching required. Describe what happened or attach a photo below.",
};

export const CHAT_QUICK_PROMPTS = [
  {
    label: "Report a lost item",
    prompt: "I lost an item and want to register it here and check matches.",
  },
  {
    label: "Report a found item",
    prompt: "I found an item and want to list it with 2 or more secret questions.",
  },
  {
    label: "Recover my item",
    prompt: "I want to recover a found item and answer its verification questions.",
  },
] as const;

export function rankMatchingReports(
  reports: ItemReport[],
  data: ChatApiResponse,
  userMessage: string
): ItemReport[] {
  const aiMatchedSet = new Set(data.matchedIds || []);
  const queryParts = [
    data.searchKeywords,
    data.extracted?.title,
    data.extracted?.description,
    data.imageAnalysis?.suggestedTitle,
    userMessage,
  ]
    .filter(Boolean)
    .join(" ");

  const targetOpposite =
    data.intent === "lost" || data.intent === "recover"
      ? "found"
      : data.intent === "found"
        ? "lost"
        : null;

  if (
    (data.intent === "recover" || /\b(newest|latest|recent|found item)\b/i.test(userMessage)) &&
    aiMatchedSet.size === 0 &&
    !data.extracted?.title
  ) {
    const wantsFound = data.intent === "recover" || /\bfound\b/i.test(userMessage);
    const wantsLost = /\blost\b/i.test(userMessage) && data.intent !== "recover";
    return reports
      .filter((r) => (wantsFound ? r.type === "found" : wantsLost ? r.type === "lost" : true))
      .sort(compareReportsByLatestListing)
      .slice(0, 3);
  }

  const scored = reports
    .map((report) => {
      const hay = [
        report.title,
        report.description,
        report.category,
        report.locationArea,
        report.extractedAttributes?.brandOrModel || "",
        (report.extractedAttributes?.colors || []).join(" "),
      ].join(" ");
      let score = computeTokenSimilarity(queryParts, hay);
      if (aiMatchedSet.has(report.id)) score += 1.0;
      if (targetOpposite && report.type === targetOpposite) score += 0.14;
      if (targetOpposite && report.type !== targetOpposite) score *= 0.82;
      if (report.status === "recovered") score -= 0.25;
      return { report, score };
    })
    .filter((entry) => entry.score >= 0.14 || aiMatchedSet.has(entry.report.id));

  scored.sort((a, b) => {
    const scoreDiff = Math.round(b.score * 20) - Math.round(a.score * 20);
    if (scoreDiff !== 0) return scoreDiff;
    return compareReportsByLatestListing(a.report, b.report);
  });

  if (scored.length === 0 && data.intent === "recover") {
    return reports
      .filter((r) => r.type === "found" && r.status !== "recovered")
      .sort(compareReportsByLatestListing)
      .slice(0, 3);
  }

  return scored.slice(0, 3).map((entry) => entry.report);
}

export function buildAttributesForDraft(
  extracted?: ChatExtractedDraft,
  img?: ChatImageAnalysis | null
): ExtractedAttributes {
  if (img?.attributes) return img.attributes;
  return {
    colors: (extracted?.colors || []).slice(0, FIELD_LIMITS.maxColors),
    material: "",
    brandOrModel: "",
    distinguishingMarks: [],
    summary: extracted?.description || extracted?.title || "",
    extractionMode: "manual",
  };
}

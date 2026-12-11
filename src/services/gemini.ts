/**
 * @module services/gemini
 * Server-side Gemini AI client for Oops! Found It: visual attribute extraction,
 * hybrid match reasoning, privacy-preserving verification questions, and advisory evaluation.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { API_ENDPOINTS, cleanEnvValue, SECURITY_LIMITS } from "@/config/limits";
import {
  ALLOWED_IMAGE_MIMES,
  DEFAULT_GEMINI_MODEL,
  GEMINI_FALLBACK_MODELS,
  MAX_UPLOAD_BYTES,
  SCORING_CONFIG,
} from "@/config/matching";
import {
  buildAnswerEvaluationPrompt,
  buildDetectiveChatPrompt,
  buildImageAnalysisPrompt,
  buildMatchEvaluationPrompt,
  buildQuestionGenerationPrompt,
} from "@/services/gemini-prompts";
import {
  deriveAnalysisFromDetectedObjects,
  normalizeDetectedObjects,
  type MappedImageAnalysis,
} from "@/services/image-analysis-mapper";
import { getLocalUploadsDir } from "@/services/storage";
import type {
  AdvisoryEvaluation,
  ItemReport,
  MatchingMode,
  PrivateClue,
  SubScores,
} from "@/types";
import {
  buildFallbackExplanation,
  computeWeightedScore,
  evaluateAnswersFallback,
} from "@/utils/scoring";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = cleanEnvValue(process.env.GEMINI_API_KEY);
  if (!apiKey) return null;
  if (cleanEnvValue(process.env.GEMINI_USE_VERTEX) === "true") {
    return new GoogleGenAI({ vertexai: true, apiKey });
  }
  return new GoogleGenAI({ apiKey });
}

function getModelCandidateChain(): string[] {
  const configured =
    cleanEnvValue(process.env.GEMINI_MODEL) || DEFAULT_GEMINI_MODEL;
  return Array.from(new Set([configured, ...GEMINI_FALLBACK_MODELS]));
}

function classifyGeminiFallback(err: unknown): {
  diagnosticCode: string;
  fallbackReason: string;
} {
  const msg = err instanceof Error ? err.message : String(err || "");
  const lower = msg.toLowerCase();
  if (lower.includes("api key not valid") || lower.includes("api_key_invalid") || lower.includes("invalid api key")) {
    return {
      diagnosticCode: "API_KEY_INVALID",
      fallbackReason: "Gemini API key was rejected — check GEMINI_API_KEY configuration in deployment settings.",
    };
  }
  if (lower.includes("permission") || lower.includes("403") || lower.includes("forbidden")) {
    return {
      diagnosticCode: "PERMISSION_DENIED",
      fallbackReason: "Gemini Vision permission was denied (403) — verify API enablement or billing.",
    };
  }
  if (lower.includes("404") || lower.includes("not found") || lower.includes("not_found")) {
    return {
      diagnosticCode: "MODEL_NOT_FOUND",
      fallbackReason: `Configured Gemini model (${DEFAULT_GEMINI_MODEL}) was not found on the endpoint.`,
    };
  }
  if (lower.includes("503") || lower.includes("unavailable") || lower.includes("high demand") || lower.includes("overloaded")) {
    return {
      diagnosticCode: "HIGH_DEMAND_503",
      fallbackReason: "Gemini AI models are currently experiencing temporary high demand (503). Please click Retry identification in a moment.",
    };
  }
  if (lower.includes("429") || lower.includes("quota") || lower.includes("resource_exhausted") || lower.includes("rate limit")) {
    return {
      diagnosticCode: "QUOTA_EXCEEDED",
      fallbackReason: "Gemini Vision quota or rate limit was temporarily reached. Try identifying again in a moment.",
    };
  }
  if (lower.includes("timeout") || lower.includes("aborted") || lower.includes("fetch") || lower.includes("network") || lower.includes("stored image")) {
    return {
      diagnosticCode: "IMAGE_FETCH_OR_NETWORK_ERROR",
      fallbackReason: "Could not reach the uploaded image or Gemini Vision timed out. Click Identify image to retry.",
    };
  }
  if (lower.includes("unparseable") || lower.includes("invalid gemini") || lower.includes("invalid question") || lower.includes("invalid evaluation")) {
    return {
      diagnosticCode: "UNPARSEABLE_JSON",
      fallbackReason: "Gemini returned an unexpected format. Click Identify image to retry or add details manually.",
    };
  }
  return {
    diagnosticCode: "GEMINI_UNAVAILABLE",
    fallbackReason: "Automatic Gemini image analysis was temporarily unavailable — click Identify image to retry or add details manually.",
  };
}

/**
 * Executes a JSON-generating Gemini call across the prioritized model chain,
 * failing over automatically on transient 503/429/404/unparseable responses
 * without failing on fatal auth rejections unless all candidates fail.
 */
async function generateJsonWithFailover<T>(
  ai: GoogleGenAI,
  contents: Parameters<GoogleGenAI["models"]["generateContent"]>[0]["contents"],
  validate?: (parsed: T) => boolean
): Promise<{ parsed: T; modelUsed: string }> {
  const models = getModelCandidateChain();
  let lastError: unknown = new Error("No Gemini models configured.");

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: { responseMimeType: "application/json" },
      });
      const parsed = parseGeminiJson<T>(response.text);
      if (!parsed || (validate && !validate(parsed))) {
        throw new Error("Gemini returned unparseable attribute JSON.");
      }
      return { parsed, modelUsed: model };
    } catch (err) {
      lastError = err;
      const { diagnosticCode } = classifyGeminiFallback(err);
      if (diagnosticCode === "API_KEY_INVALID" || diagnosticCode === "PERMISSION_DENIED") {
        throw err;
      }
    }
  }

  throw lastError;
}

export function parseGeminiJson<T>(rawText: string | undefined): T | null {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstArr = cleaned.indexOf("[");
    const lastArr = cleaned.lastIndexOf("]");
    const firstObj = cleaned.indexOf("{");
    const lastObj = cleaned.lastIndexOf("}");
    const useArray =
      firstArr !== -1 &&
      lastArr > firstArr &&
      (firstObj === -1 || firstArr < firstObj);
    const slice = useArray
      ? cleaned.slice(firstArr, lastArr + 1)
      : firstObj !== -1 && lastObj > firstObj
        ? cleaned.slice(firstObj, lastObj + 1)
        : "";
    if (!slice) return null;
    try {
      return JSON.parse(slice) as T;
    } catch {
      return null;
    }
  }
}

export type ImageAnalysisResult = MappedImageAnalysis;

async function resolveImagePayload(
  imageInput: string,
  explicitMimeType?: string
): Promise<{ mimeType: string; base64Data: string }> {
  let mimeType = explicitMimeType || "image/jpeg";
  let base64Data = "";

  if (imageInput.startsWith("data:")) {
    const match = imageInput.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      mimeType = match[1];
      base64Data = match[2];
    }
  } else if (imageInput.startsWith(API_ENDPOINTS.localMediaPrefix)) {
    const safeName = path.basename(imageInput);
    const lower = safeName.toLowerCase();
    mimeType = lower.endsWith(".png")
      ? "image/png"
      : lower.endsWith(".webp")
        ? "image/webp"
        : "image/jpeg";
    const buf = await fs.readFile(path.join(getLocalUploadsDir(), safeName));
    base64Data = buf.toString("base64");
  } else if (imageInput.startsWith("http://") || imageInput.startsWith("https://")) {
    const res = await fetch(imageInput, {
      signal: AbortSignal.timeout(SECURITY_LIMITS.mediaFetchTimeoutMs),
    });
    if (!res.ok) throw new Error("Unable to fetch stored image for analysis.");
    const rawMime = res.headers.get("content-type")?.split(";")[0]?.trim() || mimeType;
    if (
      !ALLOWED_IMAGE_MIMES.includes(
        rawMime as (typeof ALLOWED_IMAGE_MIMES)[number]
      )
    ) {
      throw new Error("Unsupported remote image content type.");
    }
    mimeType = rawMime;
    const contentLength = Number(res.headers.get("content-length") || "0");
    if (contentLength > MAX_UPLOAD_BYTES) {
      throw new Error("Remote image exceeds maximum allowed size.");
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength === 0 || buf.byteLength > MAX_UPLOAD_BYTES) {
      throw new Error("Remote image payload exceeds maximum allowed size.");
    }
    base64Data = buf.toString("base64");
  }

  if (!base64Data) {
    throw new Error("Invalid image payload for Gemini Vision.");
  }
  return { mimeType, base64Data };
}

export async function analyzeItemImage(
  imageInput: string,
  explicitMimeType?: string
): Promise<ImageAnalysisResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      suggestedCategory: "Other",
      suggestedTitle: "",
      suggestedDescription: "",
      detectedObjects: [],
      diagnosticCode: "NOT_CONFIGURED",
      fallbackReason:
        "Gemini API key not configured yet — add visual attributes manually or set GEMINI_API_KEY in deployment settings.",
      attributes: {
        colors: [],
        material: "",
        brandOrModel: "",
        distinguishingMarks: [],
        summary:
          "Gemini API key not configured yet — add visual attributes manually or set GEMINI_API_KEY in .env.local.",
        extractionMode: "deterministic-fallback",
      },
    };
  }

  try {
    const { mimeType, base64Data } = await resolveImagePayload(
      imageInput,
      explicitMimeType
    );

    const { parsed } = await generateJsonWithFailover<unknown>(ai, [
      {
        role: "user",
        parts: [
          { inlineData: { mimeType, data: base64Data } },
          { text: buildImageAnalysisPrompt() },
        ],
      },
    ]);

    const normalized = normalizeDetectedObjects(parsed);
    if (normalized.validationError) {
      return {
        suggestedCategory: "Other",
        suggestedTitle: "",
        suggestedDescription: "",
        detectedObjects: [],
        validationError: normalized.validationError,
        diagnosticCode: normalized.validationError.code,
        fallbackReason: normalized.validationError.message,
        attributes: {
          colors: [],
          material: "",
          brandOrModel: "",
          distinguishingMarks: [],
          summary: normalized.validationError.message,
          extractionMode: "deterministic-fallback",
        },
      };
    }

    return deriveAnalysisFromDetectedObjects(normalized.objects, "gemini-ai");
  } catch (err) {
    const { diagnosticCode, fallbackReason } = classifyGeminiFallback(err);
    console.warn(
      JSON.stringify({
        event: "gemini_image_analysis_fallback",
        diagnosticCode,
        model: DEFAULT_GEMINI_MODEL,
      })
    );
    return {
      suggestedCategory: "Other",
      suggestedTitle: "",
      suggestedDescription: "",
      detectedObjects: [],
      diagnosticCode,
      fallbackReason,
      attributes: {
        colors: [],
        material: "",
        brandOrModel: "",
        distinguishingMarks: [],
        summary: fallbackReason,
        extractionMode: "deterministic-fallback",
      },
    };
  }
}

export async function evaluateMatchWithGemini(
  lost: ItemReport,
  found: ItemReport,
  deterministicSubScores: SubScores
): Promise<{
  confidenceScore: number;
  subScores: SubScores;
  explanation: string;
  matchingMode: MatchingMode;
}> {
  const fallbackConfidence = computeWeightedScore(deterministicSubScores);
  const ai = getGeminiClient();

  if (!ai) {
    return {
      confidenceScore: fallbackConfidence,
      subScores: deterministicSubScores,
      explanation: buildFallbackExplanation(lost, found, deterministicSubScores),
      matchingMode: "deterministic-fallback",
    };
  }

  try {
    const prompt = buildMatchEvaluationPrompt(lost, found, deterministicSubScores);
    const { parsed } = await generateJsonWithFailover<{
      visualScore?: number;
      descriptionScore?: number;
      explanation?: string;
    }>(
      ai,
      [{ role: "user", parts: [{ text: prompt }] }],
      (candidate) => typeof candidate.explanation === "string"
    );

    const clamp = (n: unknown, fallback: number) =>
      typeof n === "number" && !Number.isNaN(n)
        ? Number(Math.min(1, Math.max(0, n)).toFixed(2))
        : fallback;

    const refinedSubScores: SubScores = {
      visual: clamp(parsed.visualScore, deterministicSubScores.visual),
      description: clamp(parsed.descriptionScore, deterministicSubScores.description),
      category: deterministicSubScores.category,
      location: deterministicSubScores.location,
      time: deterministicSubScores.time,
    };

    return {
      confidenceScore: computeWeightedScore(refinedSubScores),
      subScores: refinedSubScores,
      explanation: (parsed.explanation || "").trim(),
      matchingMode: "gemini-ai",
    };
  } catch {
    return {
      confidenceScore: fallbackConfidence,
      subScores: deterministicSubScores,
      explanation: buildFallbackExplanation(lost, found, deterministicSubScores),
      matchingMode: "deterministic-fallback",
    };
  }
}

export async function generateVerificationQuestions(
  clues: PrivateClue[],
  itemTitle: string,
  category: string
): Promise<{ questions: string[]; mode: MatchingMode }> {
  const safeTemplateQuestions = clues.map((clue, idx) => {
    const cleanHint = clue.promptHint.replace(/[?.!]+$/, "");
    return `Clue ${idx + 1}: Please describe the specific detail regarding "${cleanHint}".`;
  });

  if (clues.length === 0) {
    return {
      questions: [
        `Please describe any unique markings, stickers, or contents inside/on your ${itemTitle} that were not shown publicly.`,
      ],
      mode: "deterministic-fallback",
    };
  }

  const ai = getGeminiClient();
  if (!ai) {
    return { questions: safeTemplateQuestions, mode: "deterministic-fallback" };
  }

  try {
    const prompt = buildQuestionGenerationPrompt(clues, itemTitle, category);
    const { parsed } = await generateJsonWithFailover<{ questions?: string[] }>(
      ai,
      [{ role: "user", parts: [{ text: prompt }] }],
      (candidate) => Array.isArray(candidate.questions) && candidate.questions.length > 0
    );

    const aiQuestions = (parsed.questions || [])
      .map((q) => String(q).trim())
      .filter(Boolean)
      .slice(0, clues.length);
    const completedQuestions = clues.map(
      (_, idx) => aiQuestions[idx] || safeTemplateQuestions[idx]
    );

    return {
      questions: completedQuestions,
      mode: "gemini-ai",
    };
  } catch {
    return { questions: safeTemplateQuestions, mode: "deterministic-fallback" };
  }
}

export async function evaluateVerificationAnswers(
  clues: PrivateClue[],
  questions: string[],
  answers: string[]
): Promise<AdvisoryEvaluation> {
  const ai = getGeminiClient();
  if (!ai || clues.length === 0) {
    return evaluateAnswersFallback(clues, answers);
  }

  try {
    const prompt = buildAnswerEvaluationPrompt(clues, questions, answers);
    const { parsed } = await generateJsonWithFailover<{
      score?: number;
      verdict?: "likely_owner" | "uncertain" | "unlikely";
      summary?: string;
    }>(
      ai,
      [{ role: "user", parts: [{ text: prompt }] }],
      (candidate) => typeof candidate.summary === "string"
    );

    const score =
      typeof parsed.score === "number" && !Number.isNaN(parsed.score)
        ? Number(Math.min(1, Math.max(0, parsed.score)).toFixed(2))
        : SCORING_CONFIG.geminiFallbackNeutralScore;
    const verdict =
      parsed.verdict === "likely_owner" ||
      parsed.verdict === "uncertain" ||
      parsed.verdict === "unlikely"
        ? parsed.verdict
        : score >= SCORING_CONFIG.geminiLikelyVerdictMin
          ? "likely_owner"
          : score >= SCORING_CONFIG.geminiUncertainVerdictMin
            ? "uncertain"
            : "unlikely";

    return {
      score,
      verdict,
      summary: (parsed.summary || "").trim(),
      mode: "gemini-ai",
    };
  } catch {
    return evaluateAnswersFallback(clues, answers);
  }
}

export interface DetectiveChatTurnInput {
  message: string;
  history?: Array<{ role: "user" | "assistant"; text: string }>;
  imageSummary?: string;
  recentCatalog?: Array<{
    id: string;
    type: string;
    title: string;
    category: string;
    locationArea: string;
  }>;
}

export interface DetectiveChatTurnResult {
  intent: "lost" | "found" | "recover" | "search" | "question";
  reply: string;
  extracted: {
    title: string;
    category: ItemReport["category"];
    description: string;
    locationArea: string;
    colors: string[];
    missingFields: string[];
    suggestedQuestion: string;
  };
  searchKeywords: string;
  matchedIds: string[];
  mode: MatchingMode;
}

function buildDetectiveChatFallback(
  input: DetectiveChatTurnInput
): DetectiveChatTurnResult {
  const lower = input.message.toLowerCase();
  const intent: DetectiveChatTurnResult["intent"] =
    /\b(recover|claim|this is mine|get back|retrieve|verify ownership)\b/i.test(lower)
      ? "recover"
      : /\b(found|picked up|turned in)\b/i.test(lower)
        ? "found"
        : /\b(lost|missing|misplaced|left my|dropped|forgot)\b/i.test(lower)
          ? "lost"
          : /\b(how|what|why|tutorial|work|auto|approve|question|rule)\b/i.test(lower)
            ? "question"
            : "search";

  if (intent === "question") {
    return {
      intent,
      reply:
        "Here is how it works: anyone can list an item with 2 or more secret questions, and anyone who lost it can click Recover in chat (or This is mine on Browse) and give approximate answers—no exact spelling required and no role switching needed. Only the poster confirms pickup (never auto-approved). Tell me what you lost or found, or attach a photo!",
      extracted: {
        title: "",
        category: "Other",
        description: "",
        locationArea: "",
        colors: [],
        missingFields: [],
        suggestedQuestion: "",
      },
      searchKeywords: "",
      matchedIds: [],
      mode: "deterministic-fallback",
    };
  }

  const missingFields: string[] = [];
  if (!input.imageSummary) missingFields.push("photo (optional)");
  if (lower.trim().split(/\s+/).length < 4) missingFields.push("location and time");

  const suggestedQuestion =
    intent === "found"
      ? "What unique mark, sticker, or inside detail identifies this item?"
      : "";

  const reply =
    intent === "recover"
      ? "Pick the matching Found item below and click Claim & Verify in chat — I will ask you the finder's secret security questions right here (approximate answers are accepted)."
      : input.imageSummary
        ? `I checked your photo (${input.imageSummary}) and listed any matching community items below. You can publish your ${intent === "found" ? "Found" : "Lost"} report directly right here.`
        : intent === "found"
          ? "Got it — you can register this Found item directly below. Please enter 2 or more secret verification questions and expected answers so the owner can prove it is theirs."
          : "I searched recent community listings using your description below. You can publish this Lost report right here so everyone can see it immediately, or claim any matching Found item.";

  return {
    intent,
    reply,
    extracted: {
      title: input.message.slice(0, 80).trim(),
      category: "Other",
      description: input.message.trim(),
      locationArea: "",
      colors: [],
      missingFields,
      suggestedQuestion,
    },
    searchKeywords: input.message.trim(),
    matchedIds: [],
    mode: "deterministic-fallback",
  };
}

export async function runDetectiveChatTurn(
  input: DetectiveChatTurnInput
): Promise<DetectiveChatTurnResult> {
  const ai = getGeminiClient();
  if (!ai) return buildDetectiveChatFallback(input);

  try {
    const prompt = buildDetectiveChatPrompt({
      message: input.message,
      history: input.history || [],
      imageSummary: input.imageSummary,
      recentCatalog: input.recentCatalog || [],
    });
    const { parsed } = await generateJsonWithFailover<Partial<DetectiveChatTurnResult>>(
      ai,
      [{ role: "user", parts: [{ text: prompt }] }],
      (candidate) => typeof candidate.reply === "string" && candidate.reply.trim().length > 0
    );

    const intent =
      parsed.intent === "lost" ||
      parsed.intent === "found" ||
      parsed.intent === "recover" ||
      parsed.intent === "search" ||
      parsed.intent === "question"
        ? parsed.intent
        : "search";

    const ex = parsed.extracted;
    return {
      intent,
      reply: (parsed.reply || "").trim(),
      extracted: {
        title: typeof ex?.title === "string" ? ex.title.slice(0, 120) : "",
        category:
          ex?.category &&
          [
            "Electronics",
            "Wallets & Bags",
            "Keys",
            "Documents & IDs",
            "Jewelry & Accessories",
            "Clothing",
            "Other",
          ].includes(ex.category)
            ? ex.category
            : "Other",
        description:
          typeof ex?.description === "string" ? ex.description.slice(0, 500) : "",
        locationArea:
          typeof ex?.locationArea === "string" ? ex.locationArea.slice(0, 120) : "",
        colors: Array.isArray(ex?.colors) ? ex.colors.slice(0, 5).map(String) : [],
        missingFields: Array.isArray(ex?.missingFields)
          ? ex.missingFields.slice(0, 5).map(String)
          : [],
        suggestedQuestion:
          typeof ex?.suggestedQuestion === "string"
            ? ex.suggestedQuestion.slice(0, 180)
            : "",
      },
      searchKeywords:
        typeof parsed.searchKeywords === "string"
          ? parsed.searchKeywords.slice(0, 160)
          : input.message.slice(0, 160),
      matchedIds: Array.isArray(parsed.matchedIds)
        ? parsed.matchedIds.slice(0, 3).map(String)
        : [],
      mode: "gemini-ai",
    };
  } catch {
    return buildDetectiveChatFallback(input);
  }
}

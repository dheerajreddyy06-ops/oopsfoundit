/**
 * @module services/gemini
 * Server-side Gemini AI client for Oops! Found It: visual attribute extraction,
 * hybrid match reasoning, privacy-preserving verification questions, and advisory evaluation.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { API_ENDPOINTS, SECURITY_LIMITS } from "@/config/limits";
import {
  ALLOWED_IMAGE_MIMES,
  DEFAULT_GEMINI_MODEL,
  MAX_UPLOAD_BYTES,
  SCORING_CONFIG,
} from "@/config/matching";
import {
  buildAnswerEvaluationPrompt,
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
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (process.env.GEMINI_USE_VERTEX === "true") {
    return new GoogleGenAI({ vertexai: true, apiKey });
  }
  return new GoogleGenAI({ apiKey });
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

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            { text: buildImageAnalysisPrompt() },
          ],
        },
      ],
      config: { responseMimeType: "application/json" },
    });

    const parsed = parseGeminiJson<unknown>(response.text);
    if (!parsed) throw new Error("Gemini returned unparseable attribute JSON.");

    const normalized = normalizeDetectedObjects(parsed);
    if (normalized.validationError) {
      return {
        suggestedCategory: "Other",
        suggestedTitle: "",
        suggestedDescription: "",
        detectedObjects: [],
        validationError: normalized.validationError,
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
  } catch {
    return {
      suggestedCategory: "Other",
      suggestedTitle: "",
      suggestedDescription: "",
      detectedObjects: [],
      attributes: {
        colors: [],
        material: "",
        brandOrModel: "",
        distinguishingMarks: [],
        summary:
          "Automatic Gemini image analysis was unavailable — please review or enter visual attributes manually.",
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
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" },
    });

    const parsed = parseGeminiJson<{
      visualScore?: number;
      descriptionScore?: number;
      explanation?: string;
    }>(response.text);

    if (!parsed || typeof parsed.explanation !== "string") {
      throw new Error("Invalid Gemini match response.");
    }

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
      explanation: parsed.explanation.trim(),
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
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" },
    });

    const parsed = parseGeminiJson<{ questions?: string[] }>(response.text);
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      throw new Error("Invalid question generation output.");
    }

    return {
      questions: parsed.questions.map((q) => String(q).trim()).slice(0, clues.length),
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
    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" },
    });

    const parsed = parseGeminiJson<{
      score?: number;
      verdict?: "likely_owner" | "uncertain" | "unlikely";
      summary?: string;
    }>(response.text);

    if (!parsed || typeof parsed.summary !== "string") {
      throw new Error("Invalid evaluation JSON.");
    }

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
      summary: parsed.summary.trim(),
      mode: "gemini-ai",
    };
  } catch {
    return evaluateAnswersFallback(clues, answers);
  }
}

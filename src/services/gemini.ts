/**
 * Server-side Gemini AI client for Oops! Found It: visual attribute extraction,
 * hybrid match reasoning, privacy-preserving verification questions, and advisory evaluation.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI } from "@google/genai";
import { SECURITY_LIMITS } from "@/config/limits";
import {
  ALLOWED_IMAGE_MIMES,
  DEFAULT_GEMINI_MODEL,
  ITEM_CATEGORIES,
  MAX_UPLOAD_BYTES,
} from "@/config/matching";
import type {
  AdvisoryEvaluation,
  ExtractedAttributes,
  ItemCategory,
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
import { normalizeCategory } from "@/utils/validation";
import { getLocalUploadsDir } from "@/services/storage";

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  if (process.env.GEMINI_USE_VERTEX === "true") {
    return new GoogleGenAI({ vertexai: true, apiKey });
  }
  return new GoogleGenAI({ apiKey });
}

function parseJsonSafely<T>(rawText: string | undefined): T | null {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export interface ImageAnalysisResult {
  suggestedCategory: ItemCategory;
  attributes: ExtractedAttributes;
}

export async function analyzeItemImage(
  imageInput: string,
  explicitMimeType?: string
): Promise<ImageAnalysisResult> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      suggestedCategory: "Other",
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
    let base64Data = "";
    let mimeType = explicitMimeType || "image/jpeg";

    if (imageInput.startsWith("data:")) {
      const match = imageInput.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        mimeType = match[1];
        base64Data = match[2];
      }
    } else if (imageInput.startsWith("/api/local-media/")) {
      const safeName = path.basename(imageInput);
      const lower = safeName.toLowerCase();
      mimeType = lower.endsWith(".png")
        ? "image/png"
        : lower.endsWith(".webp")
          ? "image/webp"
          : "image/jpeg";
      const buf = await fs.readFile(
        path.join(getLocalUploadsDir(), safeName)
      );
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

    const prompt = `Analyze this lost-or-found item photograph. Return ONLY valid JSON with these exact keys:
{
  "suggestedCategory": one of ${JSON.stringify(ITEM_CATEGORIES)},
  "colors": array of 1-3 primary color strings,
  "material": short string (e.g. "Matte plastic and leatherette", "Canvas"),
  "brandOrModel": short string (e.g. "Sony WH-1000XM5", "Apple AirPods", or "Unknown"),
  "distinguishingMarks": array of 0-4 concise visible clues (stickers, scuffs, charms, patterns),
  "summary": 1-2 sentence objective visual description suitable for lost-and-found matching
}`;

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            { text: prompt },
          ],
        },
      ],
      config: {
        responseMimeType: "application/json",
      },
    });

    const parsed = parseJsonSafely<{
      suggestedCategory?: string;
      colors?: string[];
      material?: string;
      brandOrModel?: string;
      distinguishingMarks?: string[];
      summary?: string;
    }>(response.text);

    if (!parsed) throw new Error("Gemini returned unparseable attribute JSON.");

    return {
      suggestedCategory: normalizeCategory(parsed.suggestedCategory),
      attributes: {
        colors: Array.isArray(parsed.colors)
          ? parsed.colors.map(String).slice(0, 4)
          : [],
        material: typeof parsed.material === "string" ? parsed.material : "",
        brandOrModel: typeof parsed.brandOrModel === "string" ? parsed.brandOrModel : "",
        distinguishingMarks: Array.isArray(parsed.distinguishingMarks)
          ? parsed.distinguishingMarks.map(String).slice(0, 5)
          : [],
        summary:
          typeof parsed.summary === "string"
            ? parsed.summary
            : "Visual attributes extracted by Gemini.",
        extractionMode: "gemini-ai",
      },
    };
  } catch {
    return {
      suggestedCategory: "Other",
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
    const prompt = `You are the Oops! Found It AI matching engine. Compare this Lost report and Found report using their real metadata and visual attributes. Never invent facts not present below.

LOST REPORT:
- Title: ${lost.title}
- Category: ${lost.category}
- Description: ${lost.description}
- Visual Attributes: ${JSON.stringify(lost.extractedAttributes)}
- Location: ${lost.locationArea} (${lost.locationLandmark})
- Date/Time: ${lost.eventDate}

FOUND REPORT:
- Title: ${found.title}
- Category: ${found.category}
- Description: ${found.description}
- Visual Attributes: ${JSON.stringify(found.extractedAttributes)}
- Location: ${found.locationArea} (${found.locationLandmark})
- Date/Time: ${found.eventDate}

Baseline deterministic sub-scores (0.00-1.00): ${JSON.stringify(deterministicSubScores)}

Return ONLY valid JSON:
{
  "visualScore": number between 0 and 1,
  "descriptionScore": number between 0 and 1,
  "explanation": concise 2-3 sentence plain-English explanation citing specific shared or conflicting clues (visuals, category, location, timing). Remind that human verification is required.
}`;

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" },
    });

    const parsed = parseJsonSafely<{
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
    const prompt = `You are generating ownership verification questions for a ${category} item ("${itemTitle}").
Below are the finder's PRIVATE clues (promptHint + expectedDetail).
CRITICAL SECURITY RULE: Your questions MUST ask the claimant to prove they know each detail WITHOUT leaking, hinting at, or revealing any words from expectedDetail!

Private clues:
${JSON.stringify(clues)}

Return ONLY valid JSON:
{
  "questions": array of ${clues.length} clear, polite, non-leading verification questions (one per clue)
}`;

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" },
    });

    const parsed = parseJsonSafely<{ questions?: string[] }>(response.text);
    if (
      !parsed ||
      !Array.isArray(parsed.questions) ||
      parsed.questions.length === 0
    ) {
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
    const prompt = `You are an ADVISORY ownership verification assistant. Compare the claimant's answers holistically against the finder's private expected details.
EVALUATION GUIDELINES:
- Do NOT require exact verbatim memory! Accept approximate descriptions, synonyms, close color/brand phrasing, and partial recall.
- Tolerate minor spelling typos in BOTH the finder's expected detail and the claimant's answer (for example, 'dont' vs 'dot', 'haall' vs 'hall', 'scracth' vs 'scratch') by interpreting intended meaning in context of a physical item.
- If a claimant cannot recall one minor detail ("(Cannot recall this detail)" or blank) but gives enough accurate, meaningful evidence on other details to reasonably establish ownership, classify as "likely_owner" (with a realistic score such as 0.70-0.85) and note what aligned.
- Reserve "unlikely" for direct contradictions or purely vague guesses with zero supporting evidence.
- Your output is strictly advisory for the human finder; never instruct automatic approval and do not leak exact unmentioned secret details.

Verification items:
${clues
  .map(
    (c, idx) =>
      `Q${idx + 1}: ${questions[idx] || c.promptHint}\nExpected Secret Detail: ${c.expectedDetail}\nClaimant Answer: ${answers[idx] || "(No answer provided)"}`
  )
  .join("\n\n")}

Return ONLY valid JSON:
{
  "score": number between 0 and 1 representing semantic alignment,
  "verdict": one of "likely_owner" | "uncertain" | "unlikely",
  "summary": 1-2 sentence objective advisory assessment for the finder explaining which points aligned or missed
}`;

    const response = await ai.models.generateContent({
      model: DEFAULT_GEMINI_MODEL,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" },
    });

    const parsed = parseJsonSafely<{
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
        : 0.5;
    const verdict =
      parsed.verdict === "likely_owner" ||
      parsed.verdict === "uncertain" ||
      parsed.verdict === "unlikely"
        ? parsed.verdict
        : score >= 0.65
          ? "likely_owner"
          : score >= 0.35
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

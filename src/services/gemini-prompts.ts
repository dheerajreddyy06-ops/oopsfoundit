/**
 * @module services/gemini-prompts
 * Structured prompt builders for Gemini visual attribute extraction, hybrid match
 * evaluation, non-leaking verification question generation, and answer grading.
 */
import { ITEM_CATEGORIES } from "@/config/matching";
import type { ItemReport, PrivateClue, SubScores } from "@/types";

export function buildImageAnalysisPrompt(): string {
  return `Analyze this lost-or-found item photograph. Return ONLY valid JSON with these exact keys:
{
  "suggestedCategory": one of ${JSON.stringify(ITEM_CATEGORIES)},
  "colors": array of 1-3 primary color strings,
  "material": short string (e.g. "Matte plastic and leatherette", "Canvas"),
  "brandOrModel": short string (e.g. "Sony WH-1000XM5", "Apple AirPods", or "Unknown"),
  "distinguishingMarks": array of 0-4 concise visible clues (stickers, scuffs, charms, patterns),
  "summary": 1-2 sentence objective visual description suitable for lost-and-found matching
}`;
}

export function buildMatchEvaluationPrompt(
  lost: ItemReport,
  found: ItemReport,
  deterministicSubScores: SubScores
): string {
  return `You are the Oops! Found It AI matching engine. Compare this Lost report and Found report using their real metadata and visual attributes. Never invent facts not present below.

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
}

export function buildQuestionGenerationPrompt(
  clues: PrivateClue[],
  itemTitle: string,
  category: string
): string {
  return `You are generating ownership verification questions for a ${category} item ("${itemTitle}").
Below are the finder's PRIVATE clues (promptHint + expectedDetail).
CRITICAL SECURITY RULE: Your questions MUST ask the claimant to prove they know each detail WITHOUT leaking, hinting at, or revealing any words from expectedDetail!

Private clues:
${JSON.stringify(clues)}

Return ONLY valid JSON:
{
  "questions": array of ${clues.length} clear, polite, non-leading verification questions (one per clue)
}`;
}

export function buildAnswerEvaluationPrompt(
  clues: PrivateClue[],
  questions: string[],
  answers: string[]
): string {
  return `You are an ADVISORY ownership verification assistant. Compare the claimant's answers holistically against the finder's private expected details.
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
}

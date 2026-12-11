/**
 * @module services/gemini-prompts
 * Structured prompt builders for Gemini visual attribute extraction, hybrid match
 * evaluation, non-leaking verification question generation, and answer grading.
 */
import { FIELD_LIMITS } from "@/config/limits";
import type { ItemReport, PrivateClue, SubScores } from "@/types";

export function buildImageAnalysisPrompt(): string {
  return `You are an AI Image Analysis Specialist responsible for identifying objects in uploaded Lost & Found images and extracting accurate, verifiable information about them.

Analyze the supplied image and identify up to ${FIELD_LIMITS.maxDetectedObjects} clearly visible primary subjects without duplicating the same physical object. Do not use any filename or external text as visual evidence.

Classify each detected subject into EXACTLY ONE of:
- "Phone"
- "Apparel"
- "Logo"
- "Other"

Factual verification & placeholder rules:
1. Report only details supported by clear visual evidence in the image. Never fabricate technical specs, fabric composition, dates, materials, or brand associations.
2. Preserve exact capitalization and spelling of clearly visible brands/models.
3. For Phone: extract brand, model, and only verifiable details from visible design/model markings; never guess technical specs from appearance alone.
4. For Apparel: describe visible garment type, colors, visible brand/logo/pattern/silhouette/construction details; never guess fabric composition from looks — use "[MATERIAL]" when unverified.
5. For Logo: distinguish clearly readable text from inferred identity; do not identify a company solely from a vaguely similar symbol.
6. Whenever any attribute cannot be confidently verified from the image, insert the exact uppercase placeholder instead of guessing or omitting keys:
   [BRAND], [MODEL], [SCREEN_SIZE], [PROCESSOR], [STORAGE], [CAMERA_SPECS], [RELEASE_YEAR], [OPERATING_SYSTEM], [MATERIAL], [LOGO_DESCRIPTION], [PATTERN], [STYLE_DETAILS], [BRAND_NAME], [LOGO_TYPE], [DESCRIPTION], [COLOR], [VISIBLE_TEXT], [TAGLINE], [OBJECT_NAME], [CATEGORY], [NAME_OR_PLACEHOLDER], [UNKNOWN].
7. If the image is corrupted, blank, or unreadable as a valid photo, return ONLY:
[{"error":{"code":"INVALID_IMAGE","message":"The supplied input is not a valid or readable image."}}]

Return EXCLUSIVELY a raw valid JSON array (no markdown fences, no commentary, <= 200 words per object) matching these schemas:
- Phone:
{"object_type":"Phone","identified_name":"[NAME_OR_PLACEHOLDER]","attributes":{"brand":"[BRAND]","model":"[MODEL]","screen_size":"[SCREEN_SIZE]","processor":"[PROCESSOR]","storage":"[STORAGE]","rear_camera":"[CAMERA_SPECS]","front_camera":"[CAMERA_SPECS]","release_year":"[RELEASE_YEAR]","operating_system":"[OPERATING_SYSTEM]"}}
- Apparel:
{"object_type":"Apparel","identified_name":"[NAME_OR_PLACEHOLDER]","attributes":{"type":"[UNKNOWN]","material":"[MATERIAL]","primary_colors":["[COLOR]"],"brand":"[BRAND]","visible_logo":"[LOGO_DESCRIPTION]","pattern":"[PATTERN]","style_details":"[STYLE_DETAILS]"}}
- Logo:
{"object_type":"Logo","identified_name":"[BRAND_NAME]","attributes":{"brand_name":"[BRAND_NAME]","logo_type":"[LOGO_TYPE]","visual_description":"[DESCRIPTION]","dominant_colors":["[COLOR]"],"text":"[VISIBLE_TEXT]","tagline":"[TAGLINE]"}}
- Other:
{"object_type":"Other","identified_name":"[OBJECT_NAME]","attributes":{"category":"[CATEGORY]","description":"[DESCRIPTION]","primary_colors":["[COLOR]"],"material":"[MATERIAL]","visible_text":"[TEXT]"}}`;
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

export function buildDetectiveChatPrompt(input: {
  message: string;
  history: Array<{ role: "user" | "assistant"; text: string }>;
  imageSummary?: string;
  recentCatalog: Array<{
    id: string;
    type: string;
    title: string;
    category: string;
    locationArea: string;
  }>;
}): string {
  const recentHistory = input.history
    .slice(-6)
    .map((h) => `${h.role.toUpperCase()}: ${h.text}`)
    .join("\n");

  return `You are the "Oops! Found It" Lost & Found Detective chatbot. Help users in one place—whether they lost an item, found an item, uploaded a photo, or have questions about how verification works.

STRICT PLATFORM RULES:
1. Plain, warm, concise English (2-4 sentences).
2. Never fabricate item specs, locations, dates, or owner identities. If important details are missing (such as where, approximate time, or unique clue), list them in missingFields and ask kindly.
3. Exact wording is NOT required for ownership answers—approximate recall is accepted by the finder.
4. No automatic approval exists: only the human finder can confirm ownership and unlock pickup details.

CONVERSATION SO FAR:
${recentHistory || "(New conversation)"}

CURRENT USER MESSAGE: ${input.message}
${input.imageSummary ? `ATTACHED IMAGE ANALYSIS SUMMARY: ${input.imageSummary}` : ""}
RECENT PUBLIC LISTINGS (for reference): ${JSON.stringify(input.recentCatalog.slice(0, 12))}

Return ONLY valid JSON:
{
  "intent": "lost" | "found" | "recover" | "search" | "question",
  "reply": "helpful plain-English response addressing the user; if reporting a found item, invite them to provide one private verification question and secret answer",
  "extracted": {
    "title": "short item title or empty string",
    "category": "Electronics" | "Wallets & Bags" | "Keys" | "Documents & IDs" | "Jewelry & Accessories" | "Clothing" | "Other",
    "description": "concise description from stated facts or empty string",
    "locationArea": "location area if stated or empty string",
    "colors": ["array of stated colors"],
    "missingFields": ["list of useful missing info like approximate time, location, or distinguishing clue"],
    "suggestedQuestion": "for found intent, one helpful security question prompt the finder can ask the true owner, else empty string"
  },
  "searchKeywords": "space-separated search keywords",
  "matchedIds": ["up to 3 matching report IDs from RECENT PUBLIC LISTINGS if strongly relevant"]
}`;
}

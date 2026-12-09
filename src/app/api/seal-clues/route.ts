import { NextRequest, NextResponse } from "next/server";
import { verifyRequestCaller } from "@/services/auth-verify";
import { generateVerificationQuestions } from "@/services/gemini";
import { sealClues } from "@/utils/crypto";
import { sanitizeClues, sanitizeText } from "@/utils/validation";

export async function POST(req: NextRequest) {
  const caller = await verifyRequestCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      clues?: unknown;
      itemTitle?: string;
      category?: string;
    };

    const clues = sanitizeClues(body.clues);
    if (clues.length === 0) {
      return NextResponse.json(
        { error: "At least one private verification clue is required." },
        { status: 400 }
      );
    }

    const itemTitle = sanitizeText(body.itemTitle, 120) || "Found Item";
    const category = sanitizeText(body.category, 60) || "Other";

    const sealedClues = sealClues(clues);
    const { questions, mode } = await generateVerificationQuestions(
      clues,
      itemTitle,
      category
    );

    return NextResponse.json({
      sealedClues,
      verificationQuestions: questions,
      questionMode: mode,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to seal verification clues.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

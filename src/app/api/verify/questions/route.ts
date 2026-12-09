import { NextRequest, NextResponse } from "next/server";
import { verifyRequestCaller } from "@/services/auth-verify";
import { generateVerificationQuestions } from "@/services/gemini";
import { unsealClues } from "@/utils/crypto";
import { sanitizeText } from "@/utils/validation";

export async function POST(req: NextRequest) {
  const caller = await verifyRequestCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      sealedClues?: string;
      itemTitle?: string;
      category?: string;
    };

    const clues = body.sealedClues ? unsealClues(body.sealedClues) : [];
    const { questions, mode } = await generateVerificationQuestions(
      clues,
      sanitizeText(body.itemTitle, 120) || "Item",
      sanitizeText(body.category, 60) || "Other"
    );

    return NextResponse.json({ questions, mode });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Question generation failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

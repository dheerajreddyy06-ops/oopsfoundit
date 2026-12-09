import { NextRequest, NextResponse } from "next/server";
import { verifyRequestCaller } from "@/services/auth-verify";
import { evaluateVerificationAnswers } from "@/services/gemini";
import { unsealClues } from "@/utils/crypto";

export async function POST(req: NextRequest) {
  const caller = await verifyRequestCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      sealedClues?: string;
      questions?: string[];
      answers?: string[];
    };

    const clues = body.sealedClues ? unsealClues(body.sealedClues) : [];
    const questions = Array.isArray(body.questions)
      ? body.questions.map(String)
      : [];
    const answers = Array.isArray(body.answers) ? body.answers.map(String) : [];

    const advisoryEvaluation = await evaluateVerificationAnswers(
      clues,
      questions,
      answers
    );

    return NextResponse.json({ advisoryEvaluation });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Verification evaluation failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

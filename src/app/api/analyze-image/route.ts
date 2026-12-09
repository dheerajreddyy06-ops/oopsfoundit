import { NextRequest, NextResponse } from "next/server";
import { verifyRequestCaller } from "@/services/auth-verify";
import { analyzeItemImage } from "@/services/gemini";

export async function POST(req: NextRequest) {
  const caller = await verifyRequestCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      imageUrl?: string;
      base64Data?: string;
      mimeType?: string;
    };

    const imageInput =
      body.base64Data && body.mimeType
        ? `data:${body.mimeType};base64,${body.base64Data}`
        : body.imageUrl || "";

    if (!imageInput) {
      return NextResponse.json(
        { error: "Provide imageUrl or base64Data + mimeType." },
        { status: 400 }
      );
    }

    const result = await analyzeItemImage(imageInput, body.mimeType);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Image analysis failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

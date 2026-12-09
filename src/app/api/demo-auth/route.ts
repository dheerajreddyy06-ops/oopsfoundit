import { NextRequest, NextResponse } from "next/server";
import { isServerFirebaseConfigured } from "@/services/auth-verify";

export async function POST(req: NextRequest) {
  const enabled = process.env.ENABLE_DEMO_ACCOUNTS !== "false";
  if (!enabled) {
    return NextResponse.json(
      { error: "Demo Workspace is disabled in this environment." },
      { status: 403 }
    );
  }

  try {
    const body = (await req.json()) as { persona?: "seeker" | "finder" };
    const persona = body.persona === "finder" ? "finder" : "seeker";

    return NextResponse.json({
      enabled: true,
      mode: isServerFirebaseConfigured() ? "firebase" : "sandbox",
      persona,
    });
  } catch {
    return NextResponse.json(
      { error: "Invalid demo authentication request." },
      { status: 400 }
    );
  }
}

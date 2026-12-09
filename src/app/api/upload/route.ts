import { NextRequest, NextResponse } from "next/server";
import { verifyRequestCaller } from "@/services/auth-verify";
import { uploadItemImage } from "@/services/storage";

export async function POST(req: NextRequest) {
  const caller = await verifyRequestCaller(req);
  if (!caller) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "No image file provided." },
        { status: 400 }
      );
    }

    const result = await uploadItemImage(file);
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Image upload failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

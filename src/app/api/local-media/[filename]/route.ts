import fs from "node:fs/promises";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { MEDIA_POLICY } from "@/config/limits";
import { getLocalUploadsDir } from "@/services/storage";
import { noStoreInit } from "@/utils/api-security";

const SAFE_FILENAME_RE = /^[a-zA-Z0-9._-]+$/;

function getMimeType(filename: string): string | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".png")) return "image/png";
  if (lower.endsWith(".webp")) return "image/webp";
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  return null;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const { filename } = await context.params;
  const safeName = path.basename(filename);

  if (!filename || filename !== safeName || !SAFE_FILENAME_RE.test(safeName)) {
    return NextResponse.json({ error: "Invalid filename." }, noStoreInit(400));
  }

  const mimeType = getMimeType(safeName);
  if (!mimeType) {
    return NextResponse.json({ error: "Unsupported file type." }, noStoreInit(400));
  }

  try {
    const baseDir = path.resolve(getLocalUploadsDir());
    const filePath = path.resolve(baseDir, safeName);
    if (!filePath.startsWith(`${baseDir}${path.sep}`)) {
      return NextResponse.json({ error: "Invalid filename." }, noStoreInit(400));
    }
    const bytes = await fs.readFile(filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Cache-Control": `public, max-age=${MEDIA_POLICY.mediaCacheMaxAgeSec}, immutable`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Media not found." }, noStoreInit(404));
  }
}

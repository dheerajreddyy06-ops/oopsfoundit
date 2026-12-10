import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { put } from "@vercel/blob";
import { API_ENDPOINTS, MEDIA_POLICY } from "@/config/limits";
import {
  validateImageMagicBytes,
  validateImageUpload,
} from "@/utils/validation";

export function getLocalUploadsDir(): string {
  return path.join(
    process.env.VERCEL ? os.tmpdir() : process.cwd(),
    ".local-uploads"
  );
}

export interface StoredImageResult {
  url: string;
  pathname: string;
  size: number;
  storageMode: "vercel-blob" | "local-disk";
}

function getExtensionForMime(mimeType: string): string {
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  return "jpg";
}

/**
 * Uploads an item photograph through the unified storage adapter.
 * Primary: Vercel Blob when BLOB_READ_WRITE_TOKEN is configured.
 * Fallback: Stores validated bytes in gitignored `.local-uploads/` and returns a short
 * `/api/local-media/<filename>` URL that satisfies Firestore media URL length & regex rules.
 */
export async function uploadItemImage(
  file: File
): Promise<StoredImageResult> {
  const validation = validateImageUpload(file.type, file.size);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const bytes = Buffer.from(await file.arrayBuffer());
  if (!validateImageMagicBytes(bytes, file.type)) {
    throw new Error(
      "Uploaded file content does not match a valid JPEG, PNG, or WebP image."
    );
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  const safeName =
    file.name
      .replace(/[^a-zA-Z0-9._-]/g, "_")
      .slice(0, MEDIA_POLICY.uploadFilenameLength) || "item.jpg";
  const pathname = `casefiles/${Date.now()}-${safeName}`;

  if (blobToken) {
    const blob = await put(pathname, bytes, {
      access: "public",
      token: blobToken,
      contentType: file.type,
    });
    return {
      url: blob.url,
      pathname: blob.pathname,
      size: file.size,
      storageMode: "vercel-blob",
    };
  }

  const ext = getExtensionForMime(file.type);
  const localFilename = `${Date.now()}-${crypto.randomUUID().slice(0, MEDIA_POLICY.localUploadIdLength)}.${ext}`;
  const uploadDir = getLocalUploadsDir();
  await fs.mkdir(uploadDir, { recursive: true });
  await fs.writeFile(path.join(uploadDir, localFilename), bytes);

  return {
    url: `${API_ENDPOINTS.localMediaPrefix}${localFilename}`,
    pathname: localFilename,
    size: file.size,
    storageMode: "local-disk",
  };
}

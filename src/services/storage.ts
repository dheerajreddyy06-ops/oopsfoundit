import { put } from "@vercel/blob";
import { validateImageUpload } from "@/utils/validation";

export interface StoredImageResult {
  url: string;
  pathname: string;
  size: number;
  storageMode: "vercel-blob" | "local-inline";
}

/**
 * Uploads an item photograph through the unified storage adapter.
 * Primary: Vercel Blob when BLOB_READ_WRITE_TOKEN is configured.
 * Fallback: Validated inline Data URL for local development before Blob token is linked.
 */
export async function uploadItemImage(
  file: File
): Promise<StoredImageResult> {
  const validation = validateImageUpload(file.type, file.size);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const blobToken = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "item.jpg";
  const pathname = `casefiles/${Date.now()}-${safeName}`;

  if (blobToken) {
    const blob = await put(pathname, file, {
      access: "public",
      token: blobToken,
    });
    return {
      url: blob.url,
      pathname: blob.pathname,
      size: file.size,
      storageMode: "vercel-blob",
    };
  }

  // Local development fallback when BLOB_READ_WRITE_TOKEN is not yet connected
  const arrayBuffer = await file.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");
  const dataUrl = `data:${file.type};base64,${base64}`;
  return {
    url: dataUrl,
    pathname,
    size: file.size,
    storageMode: "local-inline",
  };
}

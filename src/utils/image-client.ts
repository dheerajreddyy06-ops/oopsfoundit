"use client";

/**
 * @module utils/image-client
 * Browser-side image validation, preview encoding, and canvas downscaling so
 * photos uploaded in chat or inline cards always comply with MAX_UPLOAD_BYTES.
 */
import { MAX_UPLOAD_BYTES } from "@/config/matching";

const MAX_INLINE_IMAGE_BYTES = 350 * 1024;
const MAX_DIMENSION_PX = 1280;

async function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(",");
  const mimeMatch = header.match(/data:([^;]+);base64/);
  const mime = mimeMatch ? mimeMatch[1] : "image/jpeg";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export async function prepareUploadImageFile(file: File): Promise<{
  previewUrl: string;
  base64Data: string;
  mimeType: string;
  uploadFile: File;
}> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Only JPEG, PNG, or WebP images are supported.");
  }
  if (file.size <= 0 || file.size > MAX_UPLOAD_BYTES * 2) {
    throw new Error("Image must be between 1 byte and 10 MB.");
  }

  const rawUrl = await readFileAsDataUrl(file);

  if (file.size <= MAX_INLINE_IMAGE_BYTES && (file.type === "image/jpeg" || file.type === "image/png" || file.type === "image/webp")) {
    const match = rawUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      return {
        previewUrl: rawUrl,
        mimeType: match[1],
        base64Data: match[2],
        uploadFile: file,
      };
    }
  }

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, MAX_DIMENSION_PX / Math.max(img.width, img.height, 1));
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        reject(new Error("Could not prepare photo for upload."));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
      const parts = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!parts) {
        reject(new Error("Could not encode photo."));
        return;
      }
      const baseName = file.name.replace(/\.[^.]+$/, "") || "item";
      const compressedFile = new File([dataUrlToBlob(dataUrl)], `${baseName}.jpg`, {
        type: "image/jpeg",
      });
      resolve({
        previewUrl: rawUrl,
        mimeType: parts[1],
        base64Data: parts[2],
        uploadFile: compressedFile,
      });
    };
    img.onerror = () => reject(new Error("Invalid or unreadable image file."));
    img.src = rawUrl;
  });
}

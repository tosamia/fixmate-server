import { env } from "./env.js";

export interface ImgbbUploadResult {
  url: string;
  displayUrl: string;
  thumbUrl: string | null;
  provider: "imgbb";
}

export type DetectedImageMime =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "image/gif";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function isImgbbConfigured(): boolean {
  return Boolean(env.IMGBB_API_KEY);
}

/** Detects the real image type from magic bytes (never trusts the declared header). */
export function detectImageMime(buffer: Buffer): DetectedImageMime | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  // GIF: GIF87a / GIF89a
  const header6 = buffer.subarray(0, 6).toString("ascii");
  if (header6 === "GIF87a" || header6 === "GIF89a") {
    return "image/gif";
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  return null;
}

/**
 * Uploads image bytes to ImgBB using the server-side API key.
 * Throws a plain Error with a safe message; callers translate to ApiError.
 * Never fabricates success: a URL is only returned when ImgBB confirms it.
 */
export async function uploadImageToImgbb(
  buffer: Buffer,
  fileName: string,
): Promise<ImgbbUploadResult> {
  const apiKey = env.IMGBB_API_KEY;
  if (!apiKey) {
    throw new Error("IMGBB_NOT_CONFIGURED");
  }

  const form = new FormData();
  form.append("image", new Blob([new Uint8Array(buffer)]), fileName);

  let response: Response;
  try {
    response = await fetch(
      `https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`,
      { method: "POST", body: form },
    );
  } catch {
    throw new Error("IMGBB_NETWORK_ERROR");
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const parsed = payload as {
    success?: boolean;
    data?: {
      url?: string;
      display_url?: string;
      thumb?: { url?: string };
    };
  } | null;

  if (
    !response.ok ||
    !parsed?.success ||
    typeof parsed.data?.url !== "string" ||
    typeof parsed.data?.display_url !== "string"
  ) {
    throw new Error("IMGBB_UPLOAD_FAILED");
  }

  return {
    url: parsed.data.url,
    displayUrl: parsed.data.display_url,
    thumbUrl:
      typeof parsed.data.thumb?.url === "string"
        ? parsed.data.thumb.url
        : null,
    provider: "imgbb",
  };
}

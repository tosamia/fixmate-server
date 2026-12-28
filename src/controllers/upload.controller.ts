import type { RequestHandler } from "express";
import {
  MAX_IMAGE_BYTES,
  detectImageMime,
  isImgbbConfigured,
  uploadImageToImgbb,
} from "../config/imgbb.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

/**
 * POST /api/uploads/image
 * Accepts raw binary image bytes (Content-Type: image/jpeg|png|webp|gif).
 * Used for both service images and profile photos.
 */
export const uploadImageHandler: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const body: unknown = req.body;
  if (!Buffer.isBuffer(body) || body.length === 0) {
    throw new ApiError(
      400,
      "An image file is required. Send raw image bytes with Content-Type image/jpeg, image/png, image/webp or image/gif.",
      { code: "INVALID_IMAGE" },
    );
  }

  if (body.length > MAX_IMAGE_BYTES) {
    throw new ApiError(413, "Image must be 5 MB or smaller", {
      code: "IMAGE_TOO_LARGE",
    });
  }

  const headerValue = req.headers?.["content-type"];
  const declared = (String(headerValue ?? "").split(";")[0] ?? "")
    .trim()
    .toLowerCase();
  if (!ALLOWED_MIME.has(declared)) {
    throw new ApiError(
      400,
      "Unsupported image type. Allowed formats: JPEG, PNG, WEBP, GIF.",
      { code: "UNSUPPORTED_IMAGE_FORMAT" },
    );
  }

  const detected = detectImageMime(body);
  if (!detected) {
    throw new ApiError(
      400,
      "File content is not a valid JPEG, PNG, WEBP or GIF image.",
      { code: "INVALID_IMAGE_FORMAT" },
    );
  }

  if (detected !== declared) {
    throw new ApiError(
      400,
      "Image content does not match the declared Content-Type.",
      { code: "IMAGE_TYPE_MISMATCH" },
    );
  }

  if (!isImgbbConfigured()) {
    throw new ApiError(
      503,
      "Image upload is not configured on the server. Set IMGBB_API_KEY to enable uploads.",
      { code: "IMGBB_NOT_CONFIGURED" },
    );
  }

  try {
    const purpose =
      req.query.purpose === "profile" ? "profile" : "service";
    const fileName = `fixmate-${purpose}-${Date.now()}.${EXTENSIONS[detected]}`;
    const uploaded = await uploadImageToImgbb(body, fileName);

    sendSuccess(res, {
      statusCode: 201,
      message: "Image uploaded successfully",
      data: {
        url: uploaded.url,
        displayUrl: uploaded.displayUrl,
        thumbUrl: uploaded.thumbUrl,
        provider: uploaded.provider,
        mimeType: detected,
        size: body.length,
      },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "IMGBB_NETWORK_ERROR") {
      throw new ApiError(
        502,
        "Unable to reach ImgBB. Please try again later.",
        { code: "IMGBB_NETWORK_ERROR" },
      );
    }
    if (error instanceof Error && error.message === "IMGBB_UPLOAD_FAILED") {
      throw new ApiError(
        502,
        "ImgBB rejected the image upload. Please verify the image and API key.",
        { code: "IMGBB_UPLOAD_FAILED" },
      );
    }
    throw error;
  }
};

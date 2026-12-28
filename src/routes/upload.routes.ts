import express, { Router } from "express";
import { uploadImageHandler } from "../controllers/upload.controller.js";
import { verifyToken } from "../middlewares/auth.middleware.js";

export const uploadRouter = Router();

// Raw binary parser is scoped to this route and mounted before express.json().
// Oversized payloads are rejected by the parser (413 handled in error middleware).
uploadRouter.post(
  "/uploads/image",
  verifyToken,
  express.raw({
    type: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    limit: "5mb",
  }),
  uploadImageHandler,
);

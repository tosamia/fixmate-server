import type { Response } from "express";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface SuccessResponseBody<T> {
  success: true;
  message: string;
  data: T;
  meta?: PaginationMeta;
}

export interface ErrorResponseBody {
  success: false;
  message: string;
  code: string;
  details?: unknown;
}

export interface SendSuccessOptions<T> {
  statusCode?: number;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

export function sendSuccess<T>(
  res: Response,
  options: SendSuccessOptions<T>,
): Response<SuccessResponseBody<T>> {
  const body: SuccessResponseBody<T> = {
    success: true,
    message: options.message ?? "Request successful",
    data: options.data,
  };

  if (options.meta) {
    body.meta = options.meta;
  }

  return res.status(options.statusCode ?? 200).json(body);
}

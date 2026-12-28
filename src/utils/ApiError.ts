export interface ApiErrorOptions {
  code?: string;
  details?: unknown;
  isOperational?: boolean;
}

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;
  public readonly isOperational: boolean;

  constructor(
    statusCode: number,
    message: string,
    options: ApiErrorOptions = {},
  ) {
    super(message);
    this.name = "ApiError";
    this.statusCode = statusCode;
    this.code = options.code ?? "API_ERROR";
    this.details = options.details;
    this.isOperational = options.isOperational ?? true;

    Object.setPrototypeOf(this, new.target.prototype);
    Error.captureStackTrace?.(this, this.constructor);
  }

  static badRequest(message = "Bad request", details?: unknown): ApiError {
    return new ApiError(400, message, {
      code: "BAD_REQUEST",
      ...(details !== undefined ? { details } : {}),
    });
  }

  static unauthorized(message = "Unauthorized"): ApiError {
    return new ApiError(401, message, { code: "UNAUTHORIZED" });
  }

  static forbidden(message = "Forbidden"): ApiError {
    return new ApiError(403, message, { code: "FORBIDDEN" });
  }

  static notFound(message = "Resource not found"): ApiError {
    return new ApiError(404, message, { code: "NOT_FOUND" });
  }

  static conflict(message = "Resource conflict", details?: unknown): ApiError {
    return new ApiError(409, message, {
      code: "CONFLICT",
      ...(details !== undefined ? { details } : {}),
    });
  }

  static internal(message = "Internal server error"): ApiError {
    return new ApiError(500, message, {
      code: "INTERNAL_ERROR",
      isOperational: false,
    });
  }
}

import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";

export type ValidationTarget = "body" | "query" | "params";

/**
 * Validates request input with Zod.
 *
 * Express 5 exposes `req.query` (and `req.params` in handlers) through getters,
 * so validated query/params values are stored on `res.locals` and read via
 * `getValidated<T>(res, target)`. `req.body` remains directly writable.
 */
export function validate(
  schema: ZodType,
  target: ValidationTarget = "body",
): RequestHandler {
  return async (req, res, next) => {
    try {
      const parsed = await schema.parseAsync(req[target]);

      if (target === "body") {
        req.body = parsed;
      } else {
        res.locals[target] = parsed;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function getValidated<T>(
  res: Response,
  target: Exclude<ValidationTarget, "body">,
): T {
  return res.locals[target] as T;
}

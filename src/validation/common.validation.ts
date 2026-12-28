import { ObjectId } from "mongodb";
import { z } from "zod";
import { JOB_STATUS_VALUES } from "../constants/business.constants.js";

export const objectIdSchema = z
  .string()
  .refine(
    (value) => ObjectId.isValid(value),
    "Must be a valid 24-character MongoDB ObjectId",
  );

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const jobStatusSchema = z.enum(
  JOB_STATUS_VALUES as [string, ...string[]],
);

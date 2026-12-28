import { z } from "zod";
import { USER_ROLES } from "../constants/business.constants.js";
import { objectIdSchema, paginationQuerySchema } from "./common.validation.js";

export const userRoleSchema = z.enum(USER_ROLES);

export const listUsersQuerySchema = paginationQuerySchema.extend({
  role: userRoleSchema.optional(),
  search: z.string().trim().min(1).max(100).optional(),
});

export const userIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const updateUserRoleSchema = z.object({
  role: userRoleSchema,
});

export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UserIdParams = z.infer<typeof userIdParamsSchema>;
export type UpdateUserRoleBody = z.infer<typeof updateUserRoleSchema>;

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

const optionalHttpUrl = z
  .string()
  .trim()
  .max(2048, "Image URL is too long")
  .refine(
    (value) =>
      value === "" ||
      /^https?:\/\/[^\s]+$/i.test(value),
    "Image must be a valid http(s) URL",
  );

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(80, "Name must be at most 80 characters")
      .optional(),
    phone: z
      .string()
      .trim()
      .max(20, "Phone number must be at most 20 characters")
      .refine(
        (value) =>
          value === "" ||
          (/^\+?[0-9()\-\s]+$/.test(value) &&
            value.replace(/\D/g, "").length >= 7 &&
            value.replace(/\D/g, "").length <= 15),
        "Phone number must contain 7-15 digits",
      )
      .optional(),
    area: z
      .string()
      .trim()
      .max(120, "Area must be at most 120 characters")
      .optional(),
    bio: z
      .string()
      .trim()
      .max(1000, "Bio must be at most 1000 characters")
      .optional(),
    image: z
      .union([optionalHttpUrl, z.null()])
      .optional()
      .transform((value) => (value === null ? "" : value)),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one profile field is required to update",
  });

export type UpdateProfileBody = z.infer<typeof updateProfileSchema>;
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;
export type UserIdParams = z.infer<typeof userIdParamsSchema>;
export type UpdateUserRoleBody = z.infer<typeof updateUserRoleSchema>;

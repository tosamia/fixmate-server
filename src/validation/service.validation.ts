import { z } from "zod";
import {
  SERVICE_APPROVAL_STATUSES,
  SERVICE_CATEGORIES,
  SERVICE_MODES,
} from "../constants/business.constants.js";
import { objectIdSchema } from "./common.validation.js";

export const serviceCategorySchema = z.enum(SERVICE_CATEGORIES);
export const serviceModeSchema = z.enum(SERVICE_MODES);
export const serviceApprovalStatusSchema = z.enum(SERVICE_APPROVAL_STATUSES);
export const serviceApprovalDecisionSchema = z.enum(["approved", "rejected"]);

export const SERVICE_SORT_VALUES = [
  "newest",
  "oldest",
  "price_asc",
  "price_desc",
] as const;
export const serviceSortSchema = z.enum(SERVICE_SORT_VALUES);
export type ServiceSort = (typeof SERVICE_SORT_VALUES)[number];

const imageSchema = z
  .string()
  .trim()
  .url("Image must be a valid URL")
  .refine(
    (value) => value.startsWith("http://") || value.startsWith("https://"),
    "Image URL must use http or https",
  );

const estimatedDurationSchema = z.union([
  z.string().trim().min(1, "Estimated duration is required").max(60),
  z.number().positive("Estimated duration must be positive").max(100000),
]);

export const createServiceSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters")
    .max(120, "Title must be under 120 characters"),
  category: serviceCategorySchema,
  description: z
    .string()
    .trim()
    .min(10, "Description must be at least 10 characters")
    .max(2000, "Description must be under 2000 characters"),
  image: imageSchema,
  basePrice: z
    .number({ message: "Base price must be a number" })
    .positive("Base price must be greater than 0")
    .max(10_000_000, "Base price is too large"),
  estimatedDuration: estimatedDurationSchema,
  serviceMode: serviceModeSchema,
  serviceArea: z
    .string()
    .trim()
    .min(2, "Service area must be at least 2 characters")
    .max(120, "Service area must be under 120 characters"),
  technicianName: z
    .string()
    .trim()
    .min(2, "Technician name must be at least 2 characters")
    .max(100, "Technician name must be under 100 characters")
    .optional(),
  technicianEmail: z
    .string()
    .trim()
    .email("Technician email must be valid")
    .optional(),
});

export const updateServiceSchema = createServiceSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one field is required to update",
  });

export const updateAvailabilitySchema = z.object({
  isAvailable: z.boolean({ message: "isAvailable must be a boolean" }),
});

export const updateApprovalSchema = z.object({
  approvalStatus: serviceApprovalDecisionSchema,
});

export const serviceIdParamsSchema = z.object({
  id: objectIdSchema,
});

export const listServicesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
  search: z.string().trim().min(1).max(100).optional(),
  category: serviceCategorySchema.optional(),
  mode: serviceModeSchema.optional(),
  serviceMode: serviceModeSchema.optional(),
  sort: serviceSortSchema.default("newest"),
});

export const adminListServicesQuerySchema = listServicesQuerySchema.extend({
  approvalStatus: serviceApprovalStatusSchema.optional(),
});

export type CreateServiceInput = z.infer<typeof createServiceSchema>;
export type UpdateServiceInput = z.infer<typeof updateServiceSchema>;
export type ListServicesQuery = z.infer<typeof listServicesQuerySchema>;
export type AdminListServicesQuery = z.infer<
  typeof adminListServicesQuerySchema
>;
export type ServiceIdParams = z.infer<typeof serviceIdParamsSchema>;

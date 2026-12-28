import { Router } from "express";
import {
  getCurrentUser,
  getUsers,
  updateProfile,
  updateRole,
} from "../controllers/user.controller.js";
import {
  requireAuth,
  requireRole,
} from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  listUsersQuerySchema,
  updateProfileSchema,
  updateUserRoleSchema,
  userIdParamsSchema,
} from "../validation/user.validation.js";

export const userRouter = Router();

userRouter.get("/users/me", requireAuth, getCurrentUser);

// Static route registered before dynamic "/users/:id/..." routes.
userRouter.patch(
  "/users/profile",
  requireAuth,
  validate(updateProfileSchema, "body"),
  updateProfile,
);

userRouter.get(
  "/users",
  requireAuth,
  requireRole("admin"),
  validate(listUsersQuerySchema, "query"),
  getUsers,
);

userRouter.patch(
  "/users/:id/role",
  requireAuth,
  requireRole("admin"),
  validate(userIdParamsSchema, "params"),
  validate(updateUserRoleSchema, "body"),
  updateRole,
);

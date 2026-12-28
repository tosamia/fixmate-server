import { Router } from "express";
import {
  getCurrentUser,
  getUsers,
  updateRole,
} from "../controllers/user.controller.js";
import {
  requireAuth,
  requireRole,
} from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  listUsersQuerySchema,
  updateUserRoleSchema,
  userIdParamsSchema,
} from "../validation/user.validation.js";

export const userRouter = Router();

userRouter.get("/users/me", requireAuth, getCurrentUser);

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

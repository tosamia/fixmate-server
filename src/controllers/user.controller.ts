import type { RequestHandler } from "express";
import { ObjectId } from "mongodb";
import { APP_COLLECTIONS } from "../database/collections.js";
import { getDb } from "../database/mongodb.js";
import { getValidated } from "../middlewares/validate.middleware.js";
import {
  findUserById,
  listUsers,
  updateUserProfile,
  updateUserRole,
} from "../services/user.service.js";
import { ApiError } from "../utils/ApiError.js";
import { sendSuccess } from "../utils/apiResponse.js";
import { serializeUserDocument } from "../utils/serializeUser.js";
import type {
  ListUsersQuery,
  UpdateProfileBody,
  UpdateUserRoleBody,
  UserIdParams,
} from "../validation/user.validation.js";

export const getCurrentUser: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const objectId = ObjectId.isValid(req.user.id)
    ? new ObjectId(req.user.id)
    : null;
  const doc = objectId
    ? await getDb()
        .collection(APP_COLLECTIONS.USER)
        .findOne({ _id: objectId })
    : null;

  const data = doc ? serializeUserDocument(doc) : req.user;

  sendSuccess(res, {
    message: "Current user fetched successfully",
    data,
  });
};

export const updateProfile: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const input = req.body as UpdateProfileBody;
  const updated = await updateUserProfile(req.user.id, input);

  sendSuccess(res, {
    message: "Profile updated successfully",
    data: updated,
  });
};

export const getUsers: RequestHandler = async (_req, res) => {
  const query = getValidated<ListUsersQuery>(res, "query");
  const { users, meta } = await listUsers(query);

  sendSuccess(res, {
    message: "Users fetched successfully",
    data: users,
    meta,
  });
};

export const updateRole: RequestHandler = async (req, res) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }

  const { id } = getValidated<UserIdParams>(res, "params");
  const { role } = req.body as UpdateUserRoleBody;

  if (req.user.id === id) {
    throw ApiError.badRequest("Admins cannot change their own role");
  }

  const existing = await findUserById(id);
  if (!existing) {
    throw ApiError.notFound("User not found");
  }

  const updated = await updateUserRole(id, role);

  sendSuccess(res, {
    message: "User role updated successfully",
    data: updated,
  });
};

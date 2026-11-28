import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

const idSchema = z.object({ id: z.string().min(1) });
const parse = (schema, value) => schema.parse(value);
const userWhere = (req) => ({ userId: req.prismaUserId });
const normalizePlacementStatus = (status = "APPLIED") =>
  String(status).toUpperCase().replaceAll(" ", "_");

const assertOwned = async (model, id, userId, include) => {
  const record = await prisma[model].findFirst({
    where: { id, userId },
    include,
  });
  if (!record) {
    const error = new Error("Resource not found");
    error.statusCode = 404;
    throw error;
  }
  return record;
};

export const getCurrentUser = async (req, res) => {
  try {
    const userId = req.userId;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { subscriptions: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    if (!user) {
      return res.status(404).json({ message: "user does not found" });
    }
    const { passwordHash, ...safeUser } = user;
    return res.status(200).json(safeUser);
  } catch (error) {
    return res
      .status(500)
      .json({
        success: false,
        error: {
          code: "USER_LOOKUP_FAILED",
          message: "Unable to load current user.",
        },
      });
  }
};

export const getMe = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({
    where: { id: req.prismaUserId },
    select: {
      id: true,
      name: true,
      email: true,
      imageUrl: true,
      role: true,
      credits: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      subscriptions: { orderBy: { createdAt: "desc" }, take: 1 },
      badges: { include: { badge: true } },
    },
  });
  return successResponse(res, "User fetched", user);
});

export const updateUserProfile = asyncHandler(async (req, res) => {
  const body = parse(
    z
      .object({
        name: z.string().trim().min(1).max(120).optional(),
        imageUrl: z.string().url().max(2000).optional(),
      })
      .strict(),
    req.body,
  );
  const user = await prisma.user.update({
    where: { id: req.prismaUserId },
    data: body,
    select: {
      id: true,
      name: true,
      email: true,
      imageUrl: true,
      role: true,
      credits: true,
      isActive: true,
      updatedAt: true,
    },
  });
  return successResponse(res, "Profile updated", user);
});

export const deleteAccount = asyncHandler(async (req, res) => {
  await prisma.user.update({
    where: { id: req.prismaUserId },
    data: { isActive: false },
  });
  return successResponse(res, "Account deactivated");
});

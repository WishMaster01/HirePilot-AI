import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { rankNotifications } from "../../shared/algorithms/notificationPriority.algorithm.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";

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

export const listNotifications = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where: userWhere(req),
      select: {
        id: true,
        title: true,
        message: true,
        read: true,
        metadata: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.notification.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(
    res,
    "Notifications fetched",
    rankNotifications(notifications),
    total,
    page,
  );
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const result = await prisma.notification.updateMany({
    where: { id: req.params.id, userId: req.prismaUserId },
    data: { read: true },
  });
  if (!result.count)
    throw Object.assign(new Error("Notification not found"), {
      statusCode: 404,
    });
  return successResponse(res, "Notification marked read", {
    id: req.params.id,
    read: true,
  });
});

export const deleteNotification = asyncHandler(async (req, res) => {
  const result = await prisma.notification.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Notification not found"), {
      statusCode: 404,
    });
  return successResponse(res, "Notification deleted");
});

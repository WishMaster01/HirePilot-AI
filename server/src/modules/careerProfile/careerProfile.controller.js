import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { upsertCareerProfile } from "./careerDNA.service.js";
import { careerDNAUpdateSchema } from "./careerDNA.validator.js";

export const createCareerProfile = asyncHandler(async (req, res) => {
  const body = careerDNAUpdateSchema.parse(req.body);
  const profile = await prisma.$transaction(
    (tx) => upsertCareerProfile(tx, req.prismaUserId, body),
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(res, "Career profile saved", profile, 201);
});

export const getCareerProfile = asyncHandler(async (req, res) => {
  const profile = await prisma.careerProfile.findUnique({
    where: { userId: req.prismaUserId },
    include: {
      goals: { orderBy: { updatedAt: "desc" }, take: 30 },
      targetRoles: {
        orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
        take: 20,
      },
    },
  });
  return successResponse(res, "Career profile fetched", profile);
});

export const updateCareerProfile = asyncHandler(async (req, res) => {
  const body = careerDNAUpdateSchema.parse(req.body);
  const profile = await prisma.$transaction(
    (tx) => upsertCareerProfile(tx, req.prismaUserId, body),
    { maxWait: 10000, timeout: 30000 },
  );
  return successResponse(res, "Career profile updated", profile);
});

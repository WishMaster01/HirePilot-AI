import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import { calculateModerationRisk } from "../../shared/algorithms/securityRisk.algorithm.js";
import { rankCommunityPosts } from "../../shared/algorithms/ranking.algorithm.js";
import { getPagination } from "../../shared/pagination.js";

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

export const createCommunityPost = asyncHandler(async (req, res) => {
  const body = z
    .object({
      title: z.string().trim().min(1).max(200),
      content: z.string().trim().min(1).max(20000),
      category: z.string().max(80).optional(),
    })
    .strict()
    .parse(req.body);
  const algorithmAnalysis = {
    moderationRisk: calculateModerationRisk(`${body.title} ${body.content}`),
  };
  const post = await prisma.communityPost.create({
    data: { userId: req.prismaUserId, ...body },
  });
  return successResponse(
    res,
    "Post created",
    { ...post, algorithmAnalysis },
    201,
  );
});

export const listCommunityPosts = asyncHandler(async (req, res) => {
  const { page, pageSize, skip, take } = getPagination(req.query, {
    defaultPageSize: 15,
    maxPageSize: 30,
  });
  const [posts, total] = await Promise.all([
    prisma.communityPost.findMany({
      select: {
        id: true,
        title: true,
        content: true,
        category: true,
        createdAt: true,
        user: { select: { id: true, name: true } },
        comments: {
          select: {
            id: true,
            content: true,
            createdAt: true,
            user: { select: { id: true, name: true } },
          },
          orderBy: { createdAt: "asc" },
          take: 3,
        },
        reactions: {
          select: { id: true, type: true, userId: true },
          take: 100,
        },
        _count: { select: { comments: true, reactions: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.communityPost.count(),
  ]);
  const items = rankCommunityPosts(
    posts.map((post) => ({
      ...post,
      commentCount: post._count.comments,
      reactionCount: post._count.reactions,
      likes: 0,
      shares: 0,
    })),
  );
  return res.json({
    success: true,
    message: "Posts fetched",
    data: items,
    pagination: { page, pageSize, total, hasMore: page * pageSize < total },
  });
});

export const getCommunityPost = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Post fetched",
    await prisma.communityPost.findUnique({
      where: { id: req.params.id },
      include: {
        comments: {
          orderBy: { createdAt: "asc" },
          include: { user: { select: { id: true, name: true } } },
        },
        reactions: { select: { id: true, type: true, userId: true } },
        user: { select: { id: true, name: true } },
      },
    }),
  ),
);

export const updateCommunityPost = asyncHandler(async (req, res) => {
  await assertOwned("communityPost", req.params.id, req.prismaUserId);
  const body = parse(
    z
      .object({
        title: z.string().trim().min(1).max(200).optional(),
        content: z.string().trim().min(1).max(20000).optional(),
        category: z.string().max(80).nullable().optional(),
      })
      .strict(),
    req.body,
  );
  await prisma.communityPost.updateMany({
    where: { id: req.params.id, userId: req.prismaUserId },
    data: body,
  });
  return successResponse(
    res,
    "Post updated",
    await assertOwned("communityPost", req.params.id, req.prismaUserId),
  );
});

export const deleteCommunityPost = asyncHandler(async (req, res) => {
  const result = await prisma.communityPost.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Post not found"), { statusCode: 404 });
  return successResponse(res, "Post deleted");
});

export const createCommunityComment = asyncHandler(async (req, res) => {
  const post = await prisma.communityPost.findUnique({
    where: { id: req.params.id },
    select: { id: true },
  });
  if (!post)
    throw Object.assign(new Error("Community post not found"), {
      statusCode: 404,
    });
  const body = parse(
    z.object({ content: z.string().trim().min(1).max(10000) }),
    req.body,
  );
  return successResponse(
    res,
    "Comment created",
    await prisma.communityComment.create({
      data: {
        postId: post.id,
        userId: req.prismaUserId,
        content: body.content,
      },
    }),
    201,
  );
});

export const deleteCommunityComment = asyncHandler(async (req, res) => {
  const result = await prisma.communityComment.deleteMany({
    where: { id: req.params.id, userId: req.prismaUserId },
  });
  if (!result.count)
    throw Object.assign(new Error("Comment not found"), { statusCode: 404 });
  return successResponse(res, "Comment deleted");
});

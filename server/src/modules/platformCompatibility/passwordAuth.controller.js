import { z } from "zod";
import prisma from "../../config/prisma.js";
import { successResponse } from "../../shared/apiResponse.js";
import {
  hashPassword,
  setAuthCookie,
  verifyPassword,
} from "./platformCompatibility.utils.js";

export const registerWithPassword = async (req, res) => {
  const { name, email, password } = z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      email: z.string().trim().email().max(254),
      password: z.string().min(12).max(128),
    })
    .strict()
    .parse(req.body);
  const normalizedEmail = email.toLowerCase();
  const user = await prisma.user.create({
    data: {
      name: name || normalizedEmail.split("@")[0],
      email: normalizedEmail,
      passwordHash: hashPassword(password),
      lastLoginAt: new Date(),
    },
  });
  await setAuthCookie(res, user.id);
  const { passwordHash, ...safeUser } = user;
  return res.status(201).json(safeUser);
};

export const loginWithPassword = async (req, res) => {
  const { email, password } = z
    .object({
      email: z.string().trim().email().max(254),
      password: z.string().min(1).max(128),
    })
    .strict()
    .parse(req.body);
  const user = await prisma.user.findUnique({
    where: { email: email.toLowerCase() },
  });
  if (
    !user ||
    !user.isActive ||
    !verifyPassword(password, user.passwordHash || "")
  ) {
    return res
      .status(401)
      .json({
        success: false,
        error: {
          code: "INVALID_CREDENTIALS",
          message: "Email or password is incorrect.",
        },
      });
  }
  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });
  await setAuthCookie(res, user.id);
  const { passwordHash, ...safeUser } = user;
  return res.json(safeUser);
};

export const logoutWithPost = async (req, res) => {
  res.clearCookie("token", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
  });
  return successResponse(res, "Logged out successfully");
};

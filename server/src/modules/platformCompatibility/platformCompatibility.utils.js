import crypto from "node:crypto";
import prisma from "../../config/prisma.js";
import genToken from "../../config/token.js";

export const hashPassword = (
  password,
  salt = crypto.randomBytes(16).toString("hex"),
) => {
  const hash = crypto.scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
};

export const verifyPassword = (password, storedHash = "") => {
  const [salt, hash] = storedHash.split(":");
  if (!salt || !/^[a-f\d]{128}$/i.test(hash || "")) return false;
  const candidate = crypto.scryptSync(String(password), salt, 64);
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), candidate);
};

export const setAuthCookie = async (res, userId) => {
  const token = await genToken(userId);
  res.cookie("token", token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

export const createResumeRecord = (req, defaults = {}) =>
  prisma.resume.create({
    data: {
      userId: req.prismaUserId,
      title:
        defaults.title ||
        req.body.title ||
        req.file?.filename ||
        "Untitled resume",
      content:
        defaults.content || req.body.content || req.body.resumeText || "",
      fileUrl: req.file?.filename,
      fileName: req.file?.filename,
      fileType: req.file?.mimetype,
      fileSize: req.file?.size,
    },
  });

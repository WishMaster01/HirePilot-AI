import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { errorResponse } from "../shared/apiResponse.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export const isAllowedBrowserOrigin = (origin) => {
  const allowlist = (
    process.env.ALLOWED_ORIGINS ||
    process.env.FRONTEND_URL ||
    "http://localhost:5173"
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  return allowlist.includes(origin);
};

const isAuth = async (req, res, next) => {
  try {
    const origin = req.get("origin");
    if (
      !SAFE_METHODS.has(req.method) &&
      origin &&
      !isAllowedBrowserOrigin(origin)
    ) {
      return errorResponse(
        res,
        "Request origin denied",
        "This browser origin is not allowed.",
        403,
      );
    }
    let { token } = req.cookies;

    if (!token) {
      return errorResponse(
        res,
        "Authentication required",
        "Missing token",
        401,
      );
    }
    const verifyToken = jwt.verify(token, process.env.JWT_SECRET);

    if (!verifyToken) {
      return errorResponse(
        res,
        "Authentication required",
        "Invalid token",
        401,
      );
    }
    const user = await prisma.user.findUnique({
      where: { id: verifyToken.userId },
    });
    if (!user || !user.isActive) {
      return errorResponse(
        res,
        "Authentication required",
        "Invalid or inactive account",
        401,
      );
    }
    req.userId = user.id;
    req.prismaUser = user;
    req.prismaUserId = user.id;

    next();
  } catch (error) {
    return errorResponse(
      res,
      "Authentication required",
      "Invalid or expired token",
      401,
    );
  }
};

export default isAuth;

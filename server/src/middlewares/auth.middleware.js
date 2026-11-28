import jwt from "jsonwebtoken";
import prisma from "../config/prisma.js";
import { errorResponse } from "../shared/apiResponse.js";

const isAuth = async (req, res, next) => {
  try {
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

import genToken from "../../config/token.js";
import prisma from "../../config/prisma.js";
import axios from "axios";
import { calculateLoginRisk } from "../../shared/algorithms/securityRisk.algorithm.js";
import { z } from "zod";

const verifyFirebaseToken = async (idToken) => {
  if (!process.env.FIREBASE_WEB_API_KEY) {
    const error = new Error("Firebase server configuration is missing.");
    error.statusCode = 500;
    throw error;
  }

  let data;
  try {
    const response = await axios.post(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${process.env.FIREBASE_WEB_API_KEY}`,
      { idToken },
    );
    data = response.data;
  } catch (error) {
    const firebaseMessage = error.response?.data?.error?.message;
    const mappedError = new Error(
      firebaseMessage === "CONFIGURATION_NOT_FOUND"
        ? "Firebase Authentication is not configured for this project. Enable Firebase Auth and Google sign-in in the Firebase console."
        : firebaseMessage === "API_KEY_INVALID"
          ? "Firebase API key is invalid. Check FIREBASE_WEB_API_KEY."
          : firebaseMessage === "INVALID_ID_TOKEN"
            ? "Invalid Firebase authentication token."
            : "Unable to verify Firebase authentication token.",
    );
    mappedError.statusCode = firebaseMessage === "INVALID_ID_TOKEN" ? 401 : 500;
    throw mappedError;
  }

  const firebaseUser = data?.users?.[0];
  if (!firebaseUser?.email) {
    const error = new Error("Invalid Firebase authentication token.");
    error.statusCode = 401;
    throw error;
  }

  return {
    firebaseUid: firebaseUser.localId,
    name: firebaseUser.displayName || firebaseUser.email.split("@")[0],
    email: firebaseUser.email,
    image: firebaseUser.photoUrl,
  };
};

export const googleAuth = async (req, res) => {
  try {
    const { idToken } = z
      .object({ idToken: z.string().min(1).max(10000) })
      .strict()
      .parse(req.body);

    const { name, email, image } = await verifyFirebaseToken(idToken);
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser && !existingUser.isActive) {
      const error = new Error("This account is inactive. Contact support.");
      error.statusCode = 403;
      throw error;
    }
    const lastLoginMinutesAgo = existingUser?.lastLoginAt
      ? Math.round((Date.now() - existingUser.lastLoginAt.getTime()) / 60000)
      : 1440;
    const authRisk = calculateLoginRisk({
      failedAttempts: 0,
      ipChange: false,
      deviceChange: false,
      lastLoginMinutesAgo,
    });
    const user = existingUser
      ? await prisma.user.update({
          where: { id: existingUser.id },
          data: { name, imageUrl: image, lastLoginAt: new Date() },
        })
      : await prisma.user.create({
          data: {
            name,
            email,
            imageUrl: image,
            credits: 100,
            lastLoginAt: new Date(),
          },
        });
    if (!user.isActive) {
      const error = new Error("This account is inactive. Contact support.");
      error.statusCode = 403;
      throw error;
    }
    let token = await genToken(user.id);
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
      path: "/",
    });

    const { passwordHash, ...safeUser } = user;
    return res.status(200).json({ ...safeUser, authRisk });
  } catch (error) {
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      success: false,
      error: {
        code:
          statusCode >= 500 ? "AUTHENTICATION_FAILED" : "AUTHENTICATION_ERROR",
        message:
          statusCode >= 500 && process.env.NODE_ENV === "production"
            ? "Authentication failed."
            : error.message,
      },
    });
  }
};

export const logOut = async (req, res) => {
  try {
    res.clearCookie("token", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
    return res.status(200).json({ message: "LogOut Successfully" });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: { code: "LOGOUT_FAILED", message: "Unable to log out." },
    });
  }
};

import express from "express";
import isAuth from "../../middlewares/auth.middleware.js";
import { attachPrismaUser } from "../../middlewares/prismaAuth.middleware.js";
import {
  createOrder,
  getCreditUsage,
  getMySubscription,
  razorpayWebhook,
  verifyPayment,
} from "./billing.controller.js";

const billingRouter = express.Router();
const protectedRoute = [isAuth, attachPrismaUser];

billingRouter.post("/payment/order", protectedRoute, createOrder);
billingRouter.post("/payment/webhook", razorpayWebhook);
billingRouter.post("/payment/verify", protectedRoute, verifyPayment);
billingRouter.get("/subscriptions/me", protectedRoute, getMySubscription);
billingRouter.get("/credits/usage", protectedRoute, getCreditUsage);

export default billingRouter;

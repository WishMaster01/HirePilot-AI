import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import {
  createRazorpayOrderRequest,
  getRazorpayConfig,
  verifyRazorpayPaymentSignature,
} from "../../services/razorpay.service.js";
import { getPlanConfig, orderRequestSchema } from "./plans.js";

const userWhere = (req) => ({ userId: req.prismaUserId });

const verificationSchema = z.object({
  razorpay_order_id: z.string().min(1),
  razorpay_payment_id: z.string().min(1),
  razorpay_signature: z.string().min(1),
});

const getRazorpayErrorMessage = (error) =>
  error.response?.data?.error?.description ||
  error.response?.data?.message ||
  error.message ||
  "Razorpay request failed.";

const createRazorpayOrder = async ({ req, payload }) => {
  const { keyId } = getRazorpayConfig();
  const planId = payload.planId;
  const config = getPlanConfig(planId);
  const user =
    req.prismaUser ||
    (await prisma.user.findUnique({ where: { id: req.userId } }));

  if (!user) {
    const error = new Error("User not found.");
    error.statusCode = 401;
    throw error;
  }

  const amount = config.amount;
  const credits = config.credits;
  const currency = config.currency;
  let payment;

  try {
    payment = await prisma.payment.create({
      data: {
        userId: user.id,
        provider: "razorpay",
        plan: planId,
        amount,
        currency,
        credits,
        status: "CREATED",
        metadata: { source: "checkout", planId },
      },
    });

    const order = await createRazorpayOrderRequest({
      amount,
      currency,
      receipt: payment.id,
      notes: {
        userId: user.id,
        paymentId: payment.id,
        planId,
        credits: String(credits),
      },
    });

    await prisma.payment.update({
      where: { id: payment.id },
      data: {
        providerId: order.id,
        metadata: { source: "checkout", planId, credits },
      },
    });

    return {
      provider: "razorpay",
      keyId,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      plan: planId,
      credits,
      name: "HirePilot-AI",
      description: `${config.plan} plan credits`,
    };
  } catch (error) {
    if (payment) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: "FAILED",
          metadata: {
            source: "checkout",
            planId,
            error: getRazorpayErrorMessage(error),
          },
        },
      });
    }

    const wrappedError = new Error(
      `Razorpay order creation failed: ${getRazorpayErrorMessage(error)}`,
    );
    wrappedError.statusCode = error.response?.status || 502;
    throw wrappedError;
  }
};

const activatePaidOrder = async ({
  orderId,
  paymentId,
  signature,
  verifiedBy = "client",
}) => {
  const payment = await prisma.payment.findFirst({
    where: { providerId: orderId, provider: "razorpay" },
  });

  if (!payment) {
    const error = new Error("Payment order not found.");
    error.statusCode = 404;
    throw error;
  }

  if (payment.status === "PAID") {
    if (payment.providerPaymentId === paymentId || verifiedBy === "webhook")
      return payment;
    throw Object.assign(
      new Error("This order was already settled with another payment."),
      { statusCode: 409 },
    );
  }

  if (payment.status !== "CREATED") {
    const error = new Error("Payment order is not awaiting verification.");
    error.statusCode = 409;
    throw error;
  }

  const planId = payment.plan;
  const config = getPlanConfig(planId);

  if (!config) {
    const error = new Error("Invalid payment plan.");
    error.statusCode = 400;
    throw error;
  }

  const credits = config.credits;
  const updatedPayment = await prisma.$transaction(async (tx) => {
    const claimed = await tx.payment.updateMany({
      where: { id: payment.id, status: "CREATED" },
      data: {
        status: "PAID",
        providerPaymentId: paymentId,
        metadata: {
          ...(payment.metadata || {}),
          razorpayPaymentId: paymentId,
          razorpaySignature: signature,
          verifiedBy,
        },
      },
    });
    if (!claimed.count) {
      const settledPayment = await tx.payment.findUnique({
        where: { id: payment.id },
      });
      if (
        settledPayment?.status === "PAID" &&
        (settledPayment.providerPaymentId === paymentId ||
          verifiedBy === "webhook")
      )
        return settledPayment;
      throw Object.assign(
        new Error("This order was already settled with another payment."),
        { statusCode: 409 },
      );
    }
    await tx.user.update({
      where: { id: payment.userId },
      data: { credits: { increment: credits } },
    });
    await tx.subscription.create({
      data: {
        userId: payment.userId,
        plan: config.plan,
        status: "ACTIVE",
        monthlyCreditLimit: config.monthlyCreditLimit,
        interviewLimit: config.interviewLimit,
        resumeAnalysisLimit: config.resumeAnalysisLimit,
        roadmapLimit: config.roadmapLimit,
        videoAnalysisEnabled: config.videoAnalysisEnabled || false,
        projectAnalyzerEnabled: config.projectAnalyzerEnabled || false,
      },
    });
    return tx.payment.findUnique({ where: { id: payment.id } });
  });

  return updatedPayment;
};

export const createOrder = asyncHandler(async (req, res) => {
  const payload = orderRequestSchema.parse(req.body);
  const order = await createRazorpayOrder({ req, payload });
  return successResponse(res, "Razorpay order created", order, 201);
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const payload = verificationSchema.parse(req.body);

  const isValid = verifyRazorpayPaymentSignature({
    orderId: payload.razorpay_order_id,
    paymentId: payload.razorpay_payment_id,
    signature: payload.razorpay_signature,
  });

  const ownedOrder = await prisma.payment.findFirst({
    where: {
      providerId: payload.razorpay_order_id,
      provider: "razorpay",
      userId: req.prismaUserId,
    },
  });
  if (!ownedOrder)
    return res
      .status(404)
      .json({
        success: false,
        error: { code: "NOT_FOUND", message: "Payment order not found." },
      });

  if (!isValid) {
    return res
      .status(400)
      .json({
        success: false,
        error: {
          code: "PAYMENT_SIGNATURE_INVALID",
          message: "Invalid Razorpay payment signature.",
        },
      });
  }

  await activatePaidOrder({
    orderId: payload.razorpay_order_id,
    paymentId: payload.razorpay_payment_id,
    signature: payload.razorpay_signature,
  });

  const user = await prisma.user.findUnique({
    where: { id: req.prismaUserId },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      credits: true,
      isActive: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  return res.json({
    success: true,
    message: "Payment verified and credits added",
    user,
  });
});

export const getMySubscription = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Subscription fetched",
    await prisma.subscription.findFirst({
      where: userWhere(req),
      orderBy: { createdAt: "desc" },
    }),
  ),
);

export const getCreditUsage = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Credit usage fetched",
    await prisma.aICreditUsage.findMany({
      where: userWhere(req),
      orderBy: { createdAt: "desc" },
    }),
  ),
);

export const razorpayWebhook = asyncHandler(async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !Buffer.isBuffer(req.body))
    return res
      .status(503)
      .json({
        success: false,
        error: {
          code: "WEBHOOK_UNAVAILABLE",
          message: "Webhook is not configured.",
        },
      });
  const crypto = await import("node:crypto");
  const signature = req.get("x-razorpay-signature") || "";
  const expected = crypto
    .createHmac("sha256", secret)
    .update(req.body)
    .digest();
  const supplied = Buffer.from(signature, "hex");
  if (
    expected.length !== supplied.length ||
    !crypto.timingSafeEqual(expected, supplied)
  )
    return res
      .status(400)
      .json({
        success: false,
        error: {
          code: "WEBHOOK_SIGNATURE_INVALID",
          message: "Invalid webhook signature.",
        },
      });
  let event;
  try {
    event = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res
      .status(400)
      .json({
        success: false,
        error: {
          code: "WEBHOOK_PAYLOAD_INVALID",
          message: "Invalid webhook payload.",
        },
      });
  }
  if (event.event === "payment.captured") {
    const entity = event.payload?.payment?.entity;
    if (!entity?.order_id || !entity?.id)
      return res
        .status(400)
        .json({
          success: false,
          error: {
            code: "WEBHOOK_PAYLOAD_INVALID",
            message: "Payment details are missing.",
          },
        });
    const payment = await prisma.payment.findFirst({
      where: { provider: "razorpay", providerId: entity.order_id },
    });
    if (
      !payment ||
      payment.amount !== entity.amount ||
      payment.currency !== entity.currency
    )
      return res
        .status(400)
        .json({
          success: false,
          error: {
            code: "PAYMENT_MISMATCH",
            message: "Payment does not match the order.",
          },
        });
    await activatePaidOrder({
      orderId: entity.order_id,
      paymentId: entity.id,
      verifiedBy: "webhook",
    });
  }
  return res.status(200).json({ success: true });
});

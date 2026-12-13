import React, { useEffect, useState } from "react";
import { FaCheckCircle } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { motion } from "motion/react";
import { useDispatch, useSelector } from "react-redux";
import { setUserData } from "../../../redux/userSlice";
import { createRazorpayOrder, verifyRazorpayPayment } from "../billingApi";
import Navbar from "../../../components/layout/Navbar";
import Footer from "../../../components/layout/Footer";
import AppShell from "../../../components/layout/AppShell";

const MotionDiv = motion.div;

const loadRazorpayCheckout = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () =>
      reject(
        new Error(
          "Unable to load Razorpay Checkout. Please check your connection.",
        ),
      );
    document.body.appendChild(script);
  });

function Pricing() {
  const navigate = useNavigate();
  const { userData } = useSelector((state) => state.user);
  const [selectedPlan, setSelectedPlan] = useState("pro");
  const [loadingPlan, setLoadingPlan] = useState(null);
  const [checkoutError, setCheckoutError] = useState("");
  const dispatch = useDispatch();

  useEffect(() => {
    if (window.location.search.includes("payment=")) {
      navigate("/pricing", { replace: true });
    }
  }, [navigate]);

  const plans = [
    {
      id: "free",
      name: "Free",
      price: "$0",
      credits: 100,
      description: "Perfect for beginners starting interview preparation.",
      features: [
        "100 AI Interview Credits",
        "Basic Performance Report",
        "Voice Interview Access",
        "Limited History Tracking",
      ],
      default: true,
    },
    {
      id: "basic",
      name: "Basic",
      price: "$9",
      credits: 150,
      description: "Great for focused practice and skill improvement.",
      features: [
        "150 AI Interview Credits",
        "Detailed Feedback",
        "Performance Analytics",
        "Full Interview History",
      ],
    },
    {
      id: "pro",
      name: "Pro",
      price: "$29",
      credits: 650,
      description: "Best value for serious job preparation.",
      features: [
        "650 AI Interview Credits",
        "Advanced AI Feedback",
        "Skill Trend Analysis",
        "Priority AI Processing",
      ],
      badge: "Best Value",
    },
    {
      id: "premium",
      name: "Premium",
      price: "$59",
      credits: 1500,
      description:
        "Built for intensive placement prep and complete AI coaching.",
      features: [
        "1500 AI Interview Credits",
        "Premium AI Feedback",
        "Video and Project Analysis",
        "Priority Practice Insights",
      ],
      badge: "Premium",
    },
  ];

  const handlePayment = async (plan) => {
    try {
      setLoadingPlan(plan.id);
      setCheckoutError("");

      await loadRazorpayCheckout();

      const result = await createRazorpayOrder({
        planId: plan.id,
      });

      const order = result.data?.data || result.data;

      if (!order?.keyId || !order?.orderId) {
        throw new Error("Razorpay order details were not returned.");
      }

      const checkout = new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "HirePilot-AI",
        description: order.description || `${plan.name} credits`,
        image: "/logo.png",
        order_id: order.orderId,
        theme: {
          color: "#0e8a98",
        },
        handler: async (response) => {
          try {
            setLoadingPlan("verifying");
            const verification = await verifyRazorpayPayment(response);
            if (verification.data?.user) {
              dispatch(setUserData(verification.data.user));
            }
            setCheckoutError("");
            navigate("/pricing", { replace: true });
          } catch (error) {
            console.error(error);
            setCheckoutError(
              error?.error?.message ||
                error.response?.data?.error?.message ||
                error.response?.data?.message ||
                "Payment verification failed. Please try again.",
            );
          } finally {
            setLoadingPlan(null);
          }
        },
        modal: {
          ondismiss: () => setLoadingPlan(null),
        },
      });

      checkout.open();
    } catch (error) {
      console.error(error);
      setCheckoutError(
        error?.error?.message ||
          error.response?.data?.error?.message ||
          error.response?.data?.message ||
          error.message ||
          "Unable to start Razorpay checkout. Please try again.",
      );
      setLoadingPlan(null);
    }
  };

  const content = (
    <>
      <div className="mb-10 text-center">
        <p className="eyebrow mx-auto mb-3">Credits &amp; Pro Plans</p>
        <h1 className="font-display text-3xl font-extrabold text-[#0B2536] sm:text-4xl">
          Choose your HirePilot AI plan
        </h1>
        <p className="mt-2.5 text-sm text-[#4B6475] sm:text-base">
          Flexible pricing to match your interview preparation and career intelligence goals.
        </p>
        {checkoutError && (
          <div className="mx-auto mt-5 max-w-2xl rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 ring-1 ring-red-100">
            {checkoutError}
          </div>
        )}
      </div>

      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        {plans.map((plan) => {
          const isSelected = selectedPlan === plan.id;

          return (
            <MotionDiv
              key={plan.id}
              whileHover={!plan.default ? { y: -4 } : undefined}
              onClick={() => !plan.default && setSelectedPlan(plan.id)}
              className={`relative rounded-2xl p-6 transition-all duration-300 border ${
                isSelected
                  ? "border-[#0E8A98] shadow-xl shadow-cyan-900/10 bg-white ring-2 ring-cyan-200/70"
                  : "border-[#CFEAF2] bg-white/90 shadow-md shadow-cyan-950/5"
              } ${plan.default ? "cursor-default" : "cursor-pointer"}`}
            >
              {plan.badge && (
                <div className="absolute top-5 right-5 rounded-full bg-[#043946] px-3 py-1 text-[11px] font-bold text-white shadow">
                  {plan.badge}
                </div>
              )}

              {plan.default && (
                <div className="absolute top-5 right-5 rounded-full bg-cyan-50 px-3 py-1 text-[11px] font-bold text-[#0E8A98]">
                  Default
                </div>
              )}

              <h3 className="font-display text-xl font-extrabold text-[#0B2536]">
                {plan.name}
              </h3>

              <div className="mt-4">
                <span className="font-display text-4xl font-extrabold text-[#0E8A98]">
                  {plan.price}
                </span>
                <p className="mt-1 text-sm font-semibold text-[#5A7587]">
                  {plan.credits} Credits
                </p>
              </div>

              <p className="mt-3 text-sm leading-relaxed text-[#4B6475]">
                {plan.description}
              </p>

              <div className="mt-5 space-y-2.5 text-left">
                {plan.features.map((feature, i) => (
                  <div key={i} className="flex items-center gap-2.5">
                    <FaCheckCircle className="shrink-0 text-sm text-[#0E8A98]" />
                    <span className="text-sm font-medium text-[#0B2536]">
                      {feature}
                    </span>
                  </div>
                ))}
              </div>

              {!plan.default && (
                <button
                  disabled={loadingPlan === plan.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (!isSelected) {
                      setSelectedPlan(plan.id);
                    } else {
                      handlePayment(plan);
                    }
                  }}
                  className={`mt-7 w-full rounded-full py-3 text-sm font-bold transition ${
                    isSelected
                      ? "btn-primary"
                      : "bg-cyan-50 text-[#074F60] hover:bg-cyan-100"
                  }`}
                >
                  {loadingPlan === plan.id
                    ? "Processing..."
                    : loadingPlan === "verifying"
                      ? "Verifying..."
                      : isSelected
                        ? "Proceed to Pay"
                        : "Select Plan"}
                </button>
              )}
            </MotionDiv>
          );
        })}
      </div>
    </>
  );

  if (userData) {
    return <AppShell>{content}</AppShell>;
  }

  return (
    <div className="page-shell flex min-h-screen flex-col">
      <Navbar />
      <main id="main-content" tabIndex={-1} className="wide-shell flex-1 py-10 sm:py-14">
        {content}
      </main>
      <Footer />
    </div>
  );
}

export default Pricing;

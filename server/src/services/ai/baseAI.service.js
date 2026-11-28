import { generateAIResponse } from "../../ai/aiService.js";

export const callAIJson = async ({
  system,
  user,
  prompt,
  schemaName,
  provider,
}) => {
  const startedAt = Date.now();
  const aiPrompt =
    prompt ||
    `${system || "Generate a structured AI response."}\n\nInput:\n${typeof user === "string" ? user : JSON.stringify(user || {}, null, 2)}\n\nReturn JSON only.`;
  const result = await generateAIResponse({
    provider,
    prompt: aiPrompt,
    schemaName,
  });

  if (!result.success) {
    const error = new Error("AI generation failed. Please retry shortly.");
    error.statusCode = 502;
    error.cause = result.error;
    throw error;
  }

  return {
    data: result.data,
    raw: result.raw,
    tokensUsed: result.tokensUsed,
    estimatedCostUsd: result.estimatedCostUsd,
    provider: result.provider,
    model: result.model,
    latencyMs: Date.now() - startedAt,
  };
};

export const clampScore = (value) =>
  Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

export const listFromText = (value) =>
  String(value || "")
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);

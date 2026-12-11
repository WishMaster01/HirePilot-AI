import crypto from "node:crypto";
import fs from "node:fs/promises";

export const isCloudStorageConfigured = () =>
  Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET,
  );

/**
 * Persists an uploaded file to Cloudinary when configured (outside test mode),
 * falling back to the local filename on disk when cloud credentials are absent.
 */
export const uploadFileToStorage = async ({
  filePath,
  fileName,
  mimeType,
  folder = "hirepilot/resumes",
}) => {
  if (!isCloudStorageConfigured() || process.env.NODE_ENV === "test") {
    return { fileUrl: fileName, storageProvider: "local" };
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto
    .createHash("sha1")
    .update(paramsToSign)
    .digest("hex");

  const bytes = await fs.readFile(filePath);
  const form = new FormData();
  form.append(
    "file",
    new Blob([bytes], { type: mimeType || "application/octet-stream" }),
    fileName,
  );
  form.append("api_key", apiKey);
  form.append("timestamp", String(timestamp));
  form.append("folder", folder);
  form.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/raw/upload`,
    {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(15000),
    },
  );

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw Object.assign(
      new Error(`Cloud storage upload failed (${response.status}): ${detail.slice(0, 200)}`),
      { statusCode: 502 },
    );
  }

  const payload = await response.json();
  await fs.unlink(filePath).catch(() => {});

  return {
    fileUrl: payload.secure_url || payload.url || fileName,
    storageProvider: "cloudinary",
  };
};

import path from "path";
import crypto from "crypto";
import fs from "fs";
import multer from "multer";
import { fileURLToPath } from "url";

const uploadDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../uploads",
);
fs.mkdirSync(uploadDirectory, { recursive: true });

const allowedResumeTypes = new Map([
  ["application/pdf", new Set([".pdf"])],
  [
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    new Set([".docx"]),
  ],
  ["application/msword", new Set([".doc"])],
  ["text/plain", new Set([".txt"])],
]);

const allowedMediaTypes = new Map([
  ["video/mp4", new Set([".mp4"])],
  ["video/webm", new Set([".webm"])],
  ["audio/mpeg", new Set([".mp3"])],
  ["audio/wav", new Set([".wav"])],
  ["audio/webm", new Set([".webm"])],
]);

const createFileFilter = (allowed) => (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const extensions = allowed.get(file.mimetype);
  if (
    extensions?.has(ext) &&
    path.basename(file.originalname) === file.originalname
  ) {
    cb(null, true);
    return;
  }
  cb(new Error("Unsupported file type"));
};

const secureStorage = multer.diskStorage({
  destination(req, file, cb) {
    cb(null, uploadDirectory);
  },
  filename(req, file, cb) {
    cb(
      null,
      `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`,
    );
  },
});

export const resumeUpload = multer({
  storage: secureStorage,
  limits: {
    fileSize: Number(process.env.MAX_FILE_SIZE_MB || 10) * 1024 * 1024,
  },
  fileFilter: createFileFilter(allowedResumeTypes),
});

export const mediaUpload = multer({
  storage: secureStorage,
  limits: {
    fileSize: Number(process.env.MAX_VIDEO_SIZE_MB || 100) * 1024 * 1024,
  },
  fileFilter: createFileFilter(allowedMediaTypes),
});

export { uploadDirectory };

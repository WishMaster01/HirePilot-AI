import { resumeUpload } from "./upload.middleware.js";

// Backwards compatible alias; all upload routes share the hardened storage and filters.
export const upload = resumeUpload;

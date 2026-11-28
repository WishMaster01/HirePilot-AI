import fs from "node:fs";
import path from "node:path";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { z } from "zod";
import { callAIJson } from "../../services/ai/baseAI.service.js";

export const analyzeResume = async (req, res) => {
  try {
    if (!req.file)
      throw Object.assign(new Error("Resume required"), { statusCode: 400 });
    const filepath = req.file.path;
    if (
      path.extname(req.file.originalname).toLowerCase() !== ".pdf" ||
      req.file.mimetype !== "application/pdf"
    ) {
      await fs.promises.unlink(filepath).catch(() => {});
      throw Object.assign(new Error("Upload a PDF resume."), {
        statusCode: 400,
      });
    }

    const fileBuffer = await fs.promises.readFile(filepath);
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(fileBuffer) })
      .promise;
    const pageTexts = [];
    for (let pageNum = 1; pageNum <= pdf.numPages; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      pageTexts.push(content.items.map((item) => item.str).join(" "));
    }
    const resumeText = pageTexts.join(" ").replace(/\s+/g, " ").trim();
    if (!resumeText)
      throw Object.assign(new Error("The PDF contains no extractable text."), {
        statusCode: 400,
      });

    const { data } = await callAIJson({
      system:
        "Extract the candidate role, experience, projects, and skills from the resume.",
      user: resumeText,
      schemaName: "resumeExtraction",
    });
    return res.json({
      role: data.role,
      experience: data.experience,
      projects: z.array(z.string().max(500)).max(30).parse(data.projects),
      skills: z.array(z.string().max(100)).max(100).parse(data.skills),
      resumeText,
    });
  } catch (error) {
    const statusCode =
      error.statusCode || (error.name === "ZodError" ? 400 : 500);
    return res.status(statusCode).json({
      success: false,
      error: {
        code:
          statusCode === 400 ? "VALIDATION_ERROR" : "RESUME_ANALYSIS_FAILED",
        message: statusCode >= 500 ? "Resume analysis failed." : error.message,
      },
      requestId: req.id,
    });
  } finally {
    const tempPath = req.file?.path;
    if (tempPath && fs.existsSync(tempPath))
      await fs.promises.unlink(tempPath).catch(() => {});
  }
};

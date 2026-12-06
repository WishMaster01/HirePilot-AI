import { z } from "zod";
import prisma from "../../config/prisma.js";
import asyncHandler from "../../shared/asyncHandler.js";
import { successResponse } from "../../shared/apiResponse.js";
import { CREDIT_COSTS, consumeCredits } from "../../services/credit.service.js";

import {
  generateInterviewFeedbackAI,
  generateInterviewQuestionsAI,
} from "../../services/ai/interviewAI.service.js";

import {
  calculateInterviewScore as calculateAdaptiveInterviewScore,
  generateInterviewProgress,
} from "../../shared/algorithms/adaptiveInterview.algorithm.js";
import { getPagination, paginatedResponse } from "../../shared/pagination.js";
import { recordCareerSkillEvidence } from "../careerProfile/careerDNA.service.js";

export { analyzeResume } from "./resumeInterview.controller.js";

const idSchema = z.object({ id: z.string().min(1) });
const parse = (schema, value) => schema.parse(value);
const userWhere = (req) => ({ userId: req.prismaUserId });
const loadInterviewCareerContext = async (userId) => {
  const [profile, skills, projects, interviews] = await Promise.all([
    prisma.careerProfile.findUnique({
      where: { userId },
      select: {
        experience: true,
        experienceLevel: true,
        targetRoles: {
          orderBy: [{ isPrimary: "desc" }, { updatedAt: "desc" }],
          take: 5,
          select: {
            roleTitle: true,
            seniority: true,
            requiredSkills: true,
            preferredTechnologies: true,
            isPrimary: true,
          },
        },
      },
    }),
    prisma.userSkill.findMany({
      where: { userId },
      select: { name: true, level: true, confidenceLevel: true },
      take: 100,
    }),
    prisma.projectAnalysis.findMany({
      where: { userId },
      select: { githubUrl: true, projectScore: true, architectureReview: true },
      orderBy: { updatedAt: "desc" },
      take: 3,
    }),
    prisma.interview.findMany({
      where: { userId },
      select: {
        role: true,
        feedback: {
          select: { finalScore: true, communication: true, correctness: true },
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
      orderBy: { updatedAt: "desc" },
      take: 5,
    }),
  ]);
  return {
    experience: profile?.experienceLevel || profile?.experience,
    targetRole:
      profile?.targetRoles?.find((item) => item.isPrimary) ||
      profile?.targetRoles?.[0] ||
      null,
    skills: skills.map(({ name, level, confidenceLevel }) => ({
      name,
      level,
      confidence: confidenceLevel,
    })),
    projects: projects.map(
      ({ githubUrl, projectScore, architectureReview }) => ({
        githubUrl,
        projectScore,
        architectureReview,
      }),
    ),
    interviewHistory: interviews.map(({ role, feedback }) => ({
      role,
      latestFeedback: feedback[0] || null,
    })),
  };
};
const normalizePlacementStatus = (status = "APPLIED") =>
  String(status).toUpperCase().replaceAll(" ", "_");

const assertOwned = async (model, id, userId, include) => {
  const record = await prisma[model].findFirst({
    where: { id, userId },
    include,
  });
  if (!record) {
    const error = new Error("Resource not found");
    error.statusCode = 404;
    throw error;
  }
  return record;
};

export const generateQuestion = async (req, res) => {
  try {
    const body = z
      .object({
        role: z.string().trim().min(1).max(160),
        experience: z.string().trim().min(1).max(100),
        mode: z.string().trim().min(1).max(80),
        resumeText: z.string().max(30000).optional(),
        projects: z.array(z.string().max(500)).max(30).optional(),
        skills: z.array(z.string().max(100)).max(100).optional(),
      })
      .strict()
      .parse(req.body);
    const ai = await generateInterviewQuestionsAI({
      ...body,
      company: undefined,
      careerContext: {
        ...(await loadInterviewCareerContext(req.prismaUserId)),
        suppliedResumeText: body.resumeText?.slice(0, 8000),
        suppliedProjects: body.projects,
        suppliedSkills: body.skills,
      },
    });
    const interview = await prisma.$transaction(async (tx) => {
      const debit = await tx.user.updateMany({
        where: {
          id: req.prismaUserId,
          isActive: true,
          credits: { gte: CREDIT_COSTS.INTERVIEW_QUESTIONS },
        },
        data: { credits: { decrement: CREDIT_COSTS.INTERVIEW_QUESTIONS } },
      });
      if (!debit.count) {
        await tx.aICreditUsage.create({
          data: {
            userId: req.prismaUserId,
            featureName: "INTERVIEW_QUESTIONS",
            creditsConsumed: CREDIT_COSTS.INTERVIEW_QUESTIONS,
            status: "BLOCKED",
            provider: ai.provider,
            model: ai.model,
            requestId: req.id,
            latencyMs: ai.latencyMs,
            estimatedCostUsd: ai.estimatedCostUsd,
          },
        });
        return null;
      }
      await tx.aICreditUsage.create({
        data: {
          userId: req.prismaUserId,
          featureName: "INTERVIEW_QUESTIONS",
          creditsConsumed: CREDIT_COSTS.INTERVIEW_QUESTIONS,
          tokensUsed: ai.tokensUsed,
          provider: ai.provider,
          model: ai.model,
          requestId: req.id,
          latencyMs: ai.latencyMs,
          estimatedCostUsd: ai.estimatedCostUsd,
          status: "SUCCESS",
        },
      });
      return tx.interview.create({
        data: {
          userId: req.prismaUserId,
          role: body.role,
          experience: body.experience,
          mode: body.mode,
          status: "IN_PROGRESS",
          questions: {
            create: ai.data.questions.map((question, index) => ({
              ...question,
              order: index,
              difficulty:
                question.difficulty ||
                ["easy", "easy", "medium", "medium", "hard"][index],
              timeLimit: question.timeLimit || [60, 60, 90, 90, 120][index],
            })),
          },
        },
        include: { questions: { orderBy: { order: "asc" } } },
      });
    });
    if (!interview)
      throw Object.assign(new Error("Insufficient AI credits"), {
        statusCode: 402,
      });
    const user = await prisma.user.findUnique({
      where: { id: req.prismaUserId },
      select: { name: true, credits: true },
    });
    return res.json({
      interviewId: interview.id,
      questions: interview.questions,
      userName: user.name,
      creditsLeft: user.credits,
    });
  } catch (error) {
    const statusCode =
      error.statusCode || (error.name === "ZodError" ? 400 : 502);
    return res.status(statusCode).json({
      success: false,
      error: {
        code:
          statusCode === 402
            ? "INSUFFICIENT_CREDITS"
            : statusCode === 400
              ? "VALIDATION_ERROR"
              : "INTERVIEW_GENERATION_FAILED",
        message:
          statusCode >= 500 ? "Interview generation failed." : error.message,
      },
      requestId: req.id,
    });
  }
};
export const submitAnswer = async (req, res) => {
  try {
    const body = z
      .object({
        interviewId: z.string().min(1),
        questionIndex: z.number().int().nonnegative(),
        answer: z.string().max(10000).default(""),
        timeTaken: z.number().finite().nonnegative().max(7200),
      })
      .strict()
      .parse(req.body);
    const { interviewId, questionIndex, answer, timeTaken } = body;

    const interview = await prisma.interview.findFirst({
      where: { id: interviewId, userId: req.prismaUserId },
      include: { questions: { orderBy: { order: "asc" } } },
    });

    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }

    const question = interview.questions[questionIndex];
    if (!question) {
      return res.status(400).json({ message: "Question not found" });
    }

    // If no answer
    if (!answer) {
      const feedback = "You did not submit an answer.";
      await prisma.$transaction([
        prisma.interviewAnswer.create({
          data: {
            interviewId: interview.id,
            questionId: question.id,
            answer: "",
            timeTaken,
            score: 0,
          },
        }),
        prisma.interviewFeedback.create({
          data: {
            interviewId: interview.id,
            finalScore: 0,
            feedback,
            raw: {
              questionId: question.id,
              confidence: 0,
              communication: 0,
              correctness: 0,
            },
          },
        }),
      ]);

      return res.json({
        feedback,
      });
    }

    // If time exceeded
    if (timeTaken > question.timeLimit) {
      const feedback = "Time limit exceeded. Answer not evaluated.";
      await prisma.$transaction([
        prisma.interviewAnswer.create({
          data: {
            interviewId: interview.id,
            questionId: question.id,
            answer,
            timeTaken,
            score: 0,
          },
        }),
        prisma.interviewFeedback.create({
          data: {
            interviewId: interview.id,
            finalScore: 0,
            feedback,
            raw: {
              questionId: question.id,
              confidence: 0,
              communication: 0,
              correctness: 0,
            },
          },
        }),
      ]);

      return res.json({
        feedback,
      });
    }

    const { data: parsed } = await generateInterviewFeedbackAI({
      question: question.question,
      answer,
    });

    await prisma
      .$transaction(async (tx) => {
        const debit = await tx.user.updateMany({
          where: {
            id: req.prismaUserId,
            isActive: true,
            credits: { gte: CREDIT_COSTS.INTERVIEW_FEEDBACK },
          },
          data: { credits: { decrement: CREDIT_COSTS.INTERVIEW_FEEDBACK } },
        });
        if (!debit.count) {
          await tx.aICreditUsage.create({
            data: {
              userId: req.prismaUserId,
              featureName: "INTERVIEW_FEEDBACK",
              creditsConsumed: CREDIT_COSTS.INTERVIEW_FEEDBACK,
              status: "BLOCKED",
              requestId: req.id,
            },
          });
          return false;
        }
        await tx.aICreditUsage.create({
          data: {
            userId: req.prismaUserId,
            featureName: "INTERVIEW_FEEDBACK",
            creditsConsumed: CREDIT_COSTS.INTERVIEW_FEEDBACK,
            status: "SUCCESS",
            requestId: req.id,
          },
        });
        await tx.interviewAnswer.create({
          data: {
            interviewId: interview.id,
            questionId: question.id,
            answer,
            timeTaken,
            score: Number(parsed.finalScore || 0),
          },
        });
        await tx.interviewFeedback.create({
          data: {
            interviewId: interview.id,
            confidence: Number(parsed.confidence || 0),
            communication: Number(parsed.communication || 0),
            correctness: Number(parsed.correctness || 0),
            finalScore: Number(parsed.finalScore || 0),
            feedback: parsed.feedback || "",
            raw: { ...parsed, questionId: question.id },
          },
        });
        return true;
      })
      .then((charged) => {
        if (!charged)
          throw Object.assign(new Error("Insufficient AI credits"), {
            statusCode: 402,
          });
      });

    return res.status(200).json({ feedback: parsed.feedback });
  } catch (error) {
    const statusCode =
      error.statusCode || (error.name === "ZodError" ? 400 : 500);
    return res.status(statusCode).json({
      success: false,
      error: {
        code:
          statusCode === 402
            ? "INSUFFICIENT_CREDITS"
            : statusCode === 400
              ? "VALIDATION_ERROR"
              : "ANSWER_SUBMISSION_FAILED",
        message: statusCode >= 500 ? "Unable to submit answer." : error.message,
      },
      requestId: req.id,
    });
  }
};

export const finishInterview = async (req, res) => {
  try {
    const { interviewId } = z
      .object({ interviewId: z.string().min(1) })
      .strict()
      .parse(req.body);
    const interview = await prisma.interview.findFirst({
      where: { id: interviewId, userId: req.prismaUserId },
      include: {
        questions: { orderBy: { order: "asc" } },
        answers: true,
        feedback: true,
      },
    });
    if (!interview) {
      return res.status(400).json({ message: "failed to find Interview" });
    }

    const feedbackByQuestionId = new Map(
      interview.feedback.map((item) => [item.raw?.questionId, item]),
    );
    const answerByQuestionId = new Map(
      interview.answers.map((item) => [item.questionId, item]),
    );
    const totalQuestions = interview.questions.length;

    let totalScore = 0;
    let totalConfidence = 0;
    let totalCommunication = 0;
    let totalCorrectness = 0;

    interview.questions.forEach((q) => {
      const answerRecord = answerByQuestionId.get(q.id);
      const feedbackRecord = feedbackByQuestionId.get(q.id);
      totalScore += answerRecord?.score || feedbackRecord?.finalScore || 0;
      totalConfidence += feedbackRecord?.confidence || 0;
      totalCommunication += feedbackRecord?.communication || 0;
      totalCorrectness += feedbackRecord?.correctness || 0;
    });

    const finalScore = totalQuestions ? totalScore / totalQuestions : 0;

    const avgConfidence = totalQuestions ? totalConfidence / totalQuestions : 0;

    const avgCommunication = totalQuestions
      ? totalCommunication / totalQuestions
      : 0;

    const avgCorrectness = totalQuestions
      ? totalCorrectness / totalQuestions
      : 0;

    await prisma.interview.updateMany({
      where: { id: interview.id, userId: req.prismaUserId },
      data: { finalScore, status: "COMPLETED" },
    });

    const algorithmAnalysis = {
      interviewScore: calculateAdaptiveInterviewScore(interview.feedback),
      progress: generateInterviewProgress(
        interview.answers.length,
        totalQuestions,
      ),
    };

    return res.status(200).json({
      finalScore: Number(finalScore.toFixed(1)),
      confidence: Number(avgConfidence.toFixed(1)),
      communication: Number(avgCommunication.toFixed(1)),
      correctness: Number(avgCorrectness.toFixed(1)),
      algorithmAnalysis,
      questionWiseScore: interview.questions.map((q) => {
        const answerRecord = answerByQuestionId.get(q.id);
        const feedbackRecord = feedbackByQuestionId.get(q.id);
        return {
          question: q.question,
          score: answerRecord?.score || feedbackRecord?.finalScore || 0,
          feedback: feedbackRecord?.feedback || "",
          confidence: feedbackRecord?.confidence || 0,
          communication: feedbackRecord?.communication || 0,
          correctness: feedbackRecord?.correctness || 0,
        };
      }),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: {
        code: "INTERVIEW_FINISH_FAILED",
        message: "Unable to finish interview.",
      },
    });
  }
};

export const getMyInterviews = async (req, res) => {
  try {
    const page = getPagination(req.query);
    const where = { userId: req.prismaUserId };
    const [interviews, total] = await Promise.all([
      prisma.interview.findMany({
        where,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          role: true,
          experience: true,
          mode: true,
          finalScore: true,
          status: true,
          createdAt: true,
        },
        skip: page.skip,
        take: page.take,
      }),
      prisma.interview.count({ where }),
    ]);

    return paginatedResponse(
      res,
      "Interviews fetched",
      interviews,
      total,
      page,
    );
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: {
        code: "INTERVIEW_LIST_FAILED",
        message: "Unable to load interviews.",
      },
    });
  }
};

export const getInterviewReport = async (req, res) => {
  try {
    const interview = await prisma.interview.findFirst({
      where: { id: req.params.id, userId: req.prismaUserId },
      include: {
        questions: { orderBy: { order: "asc" } },
        answers: true,
        feedback: true,
      },
    });

    if (!interview) {
      return res.status(404).json({ message: "Interview not found" });
    }

    const feedbackByQuestionId = new Map(
      interview.feedback.map((item) => [item.raw?.questionId, item]),
    );
    const answerByQuestionId = new Map(
      interview.answers.map((item) => [item.questionId, item]),
    );
    const totalQuestions = interview.questions.length;

    let totalConfidence = 0;
    let totalCommunication = 0;
    let totalCorrectness = 0;

    interview.questions.forEach((q) => {
      const feedbackRecord = feedbackByQuestionId.get(q.id);
      totalConfidence += feedbackRecord?.confidence || 0;
      totalCommunication += feedbackRecord?.communication || 0;
      totalCorrectness += feedbackRecord?.correctness || 0;
    });
    const avgConfidence = totalQuestions ? totalConfidence / totalQuestions : 0;

    const avgCommunication = totalQuestions
      ? totalCommunication / totalQuestions
      : 0;

    const avgCorrectness = totalQuestions
      ? totalCorrectness / totalQuestions
      : 0;

    return res.json({
      finalScore: interview.finalScore,
      confidence: Number(avgConfidence.toFixed(1)),
      communication: Number(avgCommunication.toFixed(1)),
      correctness: Number(avgCorrectness.toFixed(1)),
      questionWiseScore: interview.questions.map((q) => {
        const answerRecord = answerByQuestionId.get(q.id);
        const feedbackRecord = feedbackByQuestionId.get(q.id);
        return {
          ...q,
          answer: answerRecord?.answer || "",
          score: answerRecord?.score || feedbackRecord?.finalScore || 0,
          feedback: feedbackRecord?.feedback || "",
          confidence: feedbackRecord?.confidence || 0,
          communication: feedbackRecord?.communication || 0,
          correctness: feedbackRecord?.correctness || 0,
        };
      }),
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: {
        code: "INTERVIEW_REPORT_FAILED",
        message: "Unable to load interview report.",
      },
    });
  }
};

export const createInterview = asyncHandler(async (req, res) => {
  const body = parse(
    z
      .object({
        role: z.string().trim().min(1).max(160),
        experience: z.string().max(100).optional(),
        mode: z.string().trim().min(1).max(80),
        company: z.string().max(160).optional(),
        difficulty: z
          .enum(["EASY", "MEDIUM", "HARD", "easy", "medium", "hard"])
          .optional(),
        status: z.enum(["DRAFT", "IN_PROGRESS"]).optional(),
      })
      .strict(),
    req.body,
  );
  const interview = await prisma.interview.create({
    data: { ...body, userId: req.prismaUserId, status: "DRAFT" },
  });
  return successResponse(res, "Interview created", interview, 201);
});

export const listInterviews = asyncHandler(async (req, res) => {
  const page = getPagination(req.query);
  const [interviews, total] = await Promise.all([
    prisma.interview.findMany({
      where: userWhere(req),
      select: {
        id: true,
        role: true,
        experience: true,
        mode: true,
        company: true,
        difficulty: true,
        status: true,
        finalScore: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: "desc" },
      skip: page.skip,
      take: page.take,
    }),
    prisma.interview.count({ where: userWhere(req) }),
  ]);
  return paginatedResponse(res, "Interviews fetched", interviews, total, page);
});

export const getInterview = asyncHandler(async (req, res) =>
  successResponse(
    res,
    "Interview fetched",
    await assertOwned("interview", req.params.id, req.prismaUserId, {
      questions: true,
      answers: true,
      feedback: true,
      video: true,
    }),
  ),
);

export const updateInterview = asyncHandler(async (req, res) => {
  await assertOwned("interview", req.params.id, req.prismaUserId);
  const body = parse(
    z
      .object({
        role: z.string().trim().min(1).max(160).optional(),
        experience: z.string().max(100).optional(),
        mode: z.string().trim().min(1).max(80).optional(),
        company: z.string().max(160).optional(),
        difficulty: z.string().max(40).optional(),
      })
      .strict(),
    req.body,
  );
  await prisma.interview.updateMany({
    where: { id: req.params.id, userId: req.prismaUserId },
    data: body,
  });
  return successResponse(
    res,
    "Interview updated",
    await assertOwned("interview", req.params.id, req.prismaUserId),
  );
});

export const deleteInterview = asyncHandler(async (req, res) => {
  await assertOwned("interview", req.params.id, req.prismaUserId);
  await prisma.interview.delete({ where: { id: req.params.id } });
  return successResponse(res, "Interview deleted");
});

export const createInterviewQuestions = asyncHandler(async (req, res) => {
  const interview = await assertOwned(
    "interview",
    req.params.id,
    req.prismaUserId,
  );
  const careerContext = await loadInterviewCareerContext(req.prismaUserId);
  const ai = await generateInterviewQuestionsAI({
    ...interview,
    careerContext,
  });
  await consumeCredits({
    userId: req.prismaUserId,
    featureName: "INTERVIEW_QUESTIONS",
    credits: CREDIT_COSTS.INTERVIEW_QUESTIONS,
    tokensUsed: ai.tokensUsed,
    provider: ai.provider,
    model: ai.model,
    requestId: req.id,
    latencyMs: ai.latencyMs,
    estimatedCostUsd: ai.estimatedCostUsd,
    metadata: { interviewId: interview.id },
  });
  const questions = await prisma.$transaction(async (tx) => {
    const debit = await tx.user.updateMany({
      where: {
        id: req.prismaUserId,
        isActive: true,
        credits: { gte: CREDIT_COSTS.INTERVIEW_QUESTIONS },
      },
      data: { credits: { decrement: CREDIT_COSTS.INTERVIEW_QUESTIONS } },
    });
    if (!debit.count) {
      await tx.aICreditUsage.create({
        data: {
          userId: req.prismaUserId,
          featureName: "INTERVIEW_QUESTIONS",
          creditsConsumed: CREDIT_COSTS.INTERVIEW_QUESTIONS,
          status: "BLOCKED",
          provider: ai.provider,
          model: ai.model,
          requestId: req.id,
          latencyMs: ai.latencyMs,
          estimatedCostUsd: ai.estimatedCostUsd,
        },
      });
      return null;
    }
    await tx.aICreditUsage.create({
      data: {
        userId: req.prismaUserId,
        featureName: "INTERVIEW_QUESTIONS",
        creditsConsumed: CREDIT_COSTS.INTERVIEW_QUESTIONS,
        tokensUsed: ai.tokensUsed,
        provider: ai.provider,
        model: ai.model,
        requestId: req.id,
        latencyMs: ai.latencyMs,
        estimatedCostUsd: ai.estimatedCostUsd,
        status: "SUCCESS",
        metadata: { interviewId: interview.id },
      },
    });
    return Promise.all(
      ai.data.questions.map((question, index) =>
        tx.interviewQuestion.create({
          data: { ...question, order: index, interviewId: interview.id },
        }),
      ),
    );
  });
  if (!questions)
    throw Object.assign(new Error("Insufficient AI credits"), {
      statusCode: 402,
    });
  return successResponse(res, "Interview questions generated", questions);
});

export const createCompanySpecificInterview = asyncHandler(async (req, res) => {
  const body = parse(
    z
      .object({
        company: z.string().trim().min(1).max(160),
        role: z.string().trim().min(1).max(160),
        difficulty: z.enum(["easy", "medium", "hard"]).optional(),
      })
      .strict(),
    req.body,
  );
  const ai = await generateInterviewQuestionsAI({
    role: body.role,
    company: body.company,
    difficulty: body.difficulty,
    mode: "company-specific",
    careerContext: await loadInterviewCareerContext(req.prismaUserId),
  });
  const interview = await prisma.$transaction(async (tx) => {
    const debit = await tx.user.updateMany({
      where: {
        id: req.prismaUserId,
        isActive: true,
        credits: { gte: CREDIT_COSTS.INTERVIEW_QUESTIONS },
      },
      data: { credits: { decrement: CREDIT_COSTS.INTERVIEW_QUESTIONS } },
    });
    if (!debit.count)
      throw Object.assign(new Error("Insufficient AI credits"), {
        statusCode: 402,
      });
    await tx.aICreditUsage.create({
      data: {
        userId: req.prismaUserId,
        featureName: "INTERVIEW_QUESTIONS",
        creditsConsumed: CREDIT_COSTS.INTERVIEW_QUESTIONS,
        tokensUsed: ai.tokensUsed,
        provider: ai.provider,
        model: ai.model,
        requestId: req.id,
        latencyMs: ai.latencyMs,
        estimatedCostUsd: ai.estimatedCostUsd,
        status: "SUCCESS",
        metadata: { company: body.company, role: body.role },
      },
    });
    return tx.interview.create({
      data: {
        userId: req.prismaUserId,
        company: body.company,
        role: body.role,
        mode: "COMPANY_SPECIFIC",
        difficulty: body.difficulty,
        status: "IN_PROGRESS",
        questions: {
          create: ai.data.questions.map((question, index) => ({
            ...question,
            order: index,
          })),
        },
      },
      include: { questions: { orderBy: { order: "asc" } } },
    });
  });
  return successResponse(
    res,
    "Company-specific interview generated",
    interview,
    201,
  );
});

export const createInterviewAnswer = asyncHandler(async (req, res) => {
  const interview = await assertOwned(
    "interview",
    req.params.id,
    req.prismaUserId,
  );
  const body = parse(
    z
      .object({
        questionId: z.string().optional(),
        answer: z.string().max(10000),
        timeTaken: z.number().finite().nonnegative().max(7200).optional(),
      })
      .strict(),
    req.body,
  );
  if (
    body.questionId &&
    !(await prisma.interviewQuestion.findFirst({
      where: { id: body.questionId, interviewId: interview.id },
      select: { id: true },
    }))
  )
    throw Object.assign(new Error("Question not found"), { statusCode: 404 });
  const answer = await prisma.interviewAnswer.create({
    data: { ...body, interviewId: interview.id },
  });
  return successResponse(res, "Interview answer saved", answer, 201);
});

export const createInterviewFeedback = asyncHandler(async (req, res) => {
  const interview = await assertOwned(
    "interview",
    req.params.id,
    req.prismaUserId,
    { questions: true },
  );
  const body = parse(
    z
      .object({
        questionId: z.string().optional(),
        question: z.string().max(5000).optional(),
        answer: z.string().min(1).max(20000),
      })
      .strict(),
    req.body,
  );
  const ownedQuestion = body.questionId
    ? interview.questions.find((item) => item.id === body.questionId)
    : null;
  if (body.questionId && !ownedQuestion)
    throw Object.assign(new Error("Question not found"), { statusCode: 404 });
  const ai = await generateInterviewFeedbackAI({
    question: ownedQuestion?.question || body.question || "Interview response",
    answer: body.answer,
  });
  const feedback = await prisma.$transaction(
    async (tx) => {
      const debit = await tx.user.updateMany({
        where: {
          id: req.prismaUserId,
          isActive: true,
          credits: { gte: CREDIT_COSTS.INTERVIEW_FEEDBACK },
        },
        data: { credits: { decrement: CREDIT_COSTS.INTERVIEW_FEEDBACK } },
      });
      if (!debit.count) {
        await tx.aICreditUsage.create({
          data: {
            userId: req.prismaUserId,
            featureName: "INTERVIEW_FEEDBACK",
            creditsConsumed: CREDIT_COSTS.INTERVIEW_FEEDBACK,
            status: "BLOCKED",
            provider: ai.provider,
            model: ai.model,
            requestId: req.id,
            latencyMs: ai.latencyMs,
            estimatedCostUsd: ai.estimatedCostUsd,
          },
        });
        return null;
      }
      await tx.aICreditUsage.create({
        data: {
          userId: req.prismaUserId,
          featureName: "INTERVIEW_FEEDBACK",
          creditsConsumed: CREDIT_COSTS.INTERVIEW_FEEDBACK,
          tokensUsed: ai.tokensUsed,
          provider: ai.provider,
          model: ai.model,
          requestId: req.id,
          latencyMs: ai.latencyMs,
          estimatedCostUsd: ai.estimatedCostUsd,
          status: "SUCCESS",
          metadata: { interviewId: interview.id },
        },
      });
      const saved = await tx.interviewFeedback.create({
        data: {
          interviewId: interview.id,
          ...ai.data,
          raw: { ...ai.data, questionId: body.questionId },
        },
      });
      if (Number.isFinite(ai.data.communication)) {
        await recordCareerSkillEvidence(tx, {
          userId: req.prismaUserId,
          skillName: "Communication",
          category: "SOFT_SKILL",
          sourceType: "INTERVIEW",
          sourceId: saved.id,
          origin: "AI_DERIVED",
          claim: `Interview communication evaluation scored ${ai.data.communication}/100.`,
          qualityScore: 45,
          strengthScore: ai.data.communication,
          sourceUpdatedAt: saved.updatedAt,
        });
      }
      await tx.interview.updateMany({
        where: { id: interview.id, userId: req.prismaUserId },
        data: { finalScore: ai.data.finalScore, status: "COMPLETED" },
      });
      return saved;
    },
    { maxWait: 10000, timeout: 30000 },
  );
  if (!feedback)
    throw Object.assign(new Error("Insufficient AI credits"), {
      statusCode: 402,
    });
  return successResponse(res, "Interview feedback generated", feedback);
});

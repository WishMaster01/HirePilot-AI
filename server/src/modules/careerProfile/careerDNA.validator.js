import { z } from "zod";

const text = (max) => z.string().trim().min(1).max(max);
const strings = (maxItems, maxLength) => z.array(text(maxLength)).max(maxItems);

export const careerDNAUpdateSchema = z
  .object({
    education: z.string().trim().max(1000).nullable().optional(),
    degree: z.string().trim().max(200).nullable().optional(),
    graduationYear: z.number().int().min(1950).max(2100).nullable().optional(),
    experience: z.string().trim().max(20000).nullable().optional(),
    experienceLevel: z.string().trim().max(80).nullable().optional(),
    location: z.string().trim().max(160).nullable().optional(),
    preferredLocations: strings(20, 160).optional(),
    workPreference: z.string().trim().max(80).nullable().optional(),
    techStack: strings(100, 100).optional(),
    projects: strings(100, 2000).optional(),
    interests: strings(100, 200).optional(),
    targetRoles: strings(20, 160).optional(),
  })
  .strict();

export const careerGoalSchema = z
  .object({
    id: z.string().min(1).optional(),
    goalType: z.enum(["SHORT_TERM", "LONG_TERM", "OTHER"]).default("OTHER"),
    title: text(200),
    description: z.string().trim().max(2000).nullable().optional(),
    targetDate: z.coerce.date().nullable().optional(),
    status: z
      .enum(["ACTIVE", "COMPLETED", "PAUSED", "CANCELLED"])
      .default("ACTIVE"),
  })
  .strict();

export const targetRoleSchema = z
  .object({
    roleTitle: text(160),
    seniority: z.string().trim().max(80).nullable().optional(),
    industry: z.string().trim().max(120).nullable().optional(),
    targetCompanies: strings(30, 160).default([]),
    locations: strings(30, 160).default([]),
    employmentType: z.string().trim().max(80).nullable().optional(),
    requiredSkills: strings(100, 100).default([]),
    preferredTechnologies: strings(100, 100).default([]),
    isPrimary: z.boolean().default(true),
  })
  .strict();

export const careerSkillCreateSchema = z
  .object({
    name: text(100),
    category: z.string().trim().max(100).nullable().optional(),
    proficiency: z
      .enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"])
      .optional(),
  })
  .strict();

export const careerSkillUpdateSchema = z
  .object({
    category: z.string().trim().max(100).nullable().optional(),
    proficiency: z
      .enum(["BEGINNER", "INTERMEDIATE", "ADVANCED", "EXPERT"])
      .nullable()
      .optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "Provide at least one skill field to update.",
  );

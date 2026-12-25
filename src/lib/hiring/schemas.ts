import { z } from "zod";
import { EMPLOYMENT_TYPES, FIELD_TYPES, INTERVIEW_MODES, INTERVIEW_STATUSES, ONBOARDING_KINDS, OPENING_STATUSES, RECOMMENDATIONS, WORK_MODES } from "./types";
import { normalizeSkills } from "./domain";

const optionalText = (max: number) =>
  z.string().trim().max(max).transform((s) => (s === "" ? null : s));
const optionalHttp = z
  .string()
  .trim()
  .transform((s) => (s === "" ? null : s))
  .refine((s) => s === null || /^https?:\/\/\S+$/i.test(s), "Must be an http(s) link");
const optionalNumber = (min: number, max: number, label: string) =>
  z
    .union([z.literal("").transform(() => null), z.coerce.number({ message: `${label} must be a number` })])
    .nullable()
    .refine((n) => n === null || (n >= min && n <= max), `${label} must be between ${min} and ${max}`);
const skillsInput = z.union([z.string(), z.array(z.string())]).transform((v) => normalizeSkills(v));

export const candidateProfileSchema = z.object({
  headline: optionalText(140),
  summary: optionalText(2000),
  location: optionalText(120),
  years_experience: optionalNumber(0, 60, "Experience"),
  expected_ctc_lpa: optionalNumber(0, 1000, "Expected CTC"),
  skills: skillsInput,
  resume_url: optionalHttp,
  linkedin_url: optionalHttp,
  github_url: optionalHttp,
  contact_email: z.string().trim().email("Enter a valid email").or(z.literal("")).transform((s) => (s === "" ? null : s)),
  open_to_work: z.boolean(),
  discoverable: z.boolean(),
});
export type CandidateProfileInput = z.input<typeof candidateProfileSchema>;

export const companySchema = z.object({
  name: z.string().trim().min(2, "Company name needs at least 2 characters").max(120),
  website: optionalHttp,
  industry: optionalText(80),
  location: optionalText(120),
  about: optionalText(2000),
});

export const openingSchema = z
  .object({
    title: z.string().trim().min(3, "Title needs at least 3 characters").max(120),
    description: z.string().trim().max(8000),
    location: optionalText(120),
    employment_type: z.enum(EMPLOYMENT_TYPES),
    work_mode: z.enum(WORK_MODES),
    min_years: optionalNumber(0, 60, "Minimum experience"),
    max_years: optionalNumber(0, 60, "Maximum experience"),
    salary_min_lpa: optionalNumber(0, 1000, "Minimum salary"),
    salary_max_lpa: optionalNumber(0, 1000, "Maximum salary"),
    skills: skillsInput,
    referral_bonus_inr: z.coerce.number().int("Bonus must be a whole number").min(0).max(5_000_000),
    openings_count: z.coerce.number().int().min(1).max(500),
    status: z.enum(OPENING_STATUSES),
  })
  .refine((o) => o.min_years == null || o.max_years == null || o.max_years >= o.min_years, {
    message: "Maximum experience must be at least the minimum",
    path: ["max_years"],
  })
  .refine((o) => o.salary_min_lpa == null || o.salary_max_lpa == null || o.salary_max_lpa >= o.salary_min_lpa, {
    message: "Maximum salary must be at least the minimum",
    path: ["salary_max_lpa"],
  });
export type OpeningInput = z.input<typeof openingSchema>;

const fieldSchema = z
  .object({
    key: z.string().trim(),
    label: z.string().trim().min(1, "Label is required").max(80),
    type: z.enum(FIELD_TYPES),
    required: z.boolean(),
    options: z.array(z.string().trim().min(1)).optional(),
  })
  .transform((f) => (f.type === "select" ? f : { ...f, options: undefined }));

export const templateItemSchema = z.object({
  kind: z.enum(ONBOARDING_KINDS),
  title: z.string().trim().min(2, "Item title needs at least 2 characters").max(120),
  description: z.string().trim().max(500),
  required: z.boolean(),
  due_days: z.union([z.literal("").transform(() => null), z.coerce.number().int().min(0).max(365)]).nullable(),
  fields: z.array(fieldSchema),
});

export const templateSchema = z.object({
  name: z.string().trim().min(2, "Template name needs at least 2 characters").max(80),
  is_default: z.boolean(),
  items: z.array(templateItemSchema).max(60),
});
export type TemplateInput = z.input<typeof templateSchema>;

export const interviewSchema = z.object({
  scheduled_at: z.string().min(1, "Pick a date and time"),
  mode: z.enum(INTERVIEW_MODES),
  interviewer: optionalText(120),
  meeting_url: optionalHttp,
});

export const feedbackSchema = z.object({
  status: z.enum(INTERVIEW_STATUSES),
  rating: optionalNumber(1, 5, "Rating"),
  recommendation: z.enum(RECOMMENDATIONS).nullable(),
  feedback: z.string().trim().max(4000),
});

export const nominationSchema = z.object({
  opening_id: z.uuid("Pick an opening"),
  candidate_id: z.uuid("Pick a candidate"),
  note: z.string().trim().max(1000),
});

export const applicationSchema = z.object({
  note: z.string().trim().max(1000),
});

const EMAIL = z.string().trim().email("Enter a valid email");
export const registerSchema = z
  .object({
    role: z.enum(["candidate", "hr", "freelance", "client"]),
    full_name: z.string().trim().min(2, "Enter your name").max(80),
    email: EMAIL,
    password: z.string().min(8, "Password needs at least 8 characters").max(72),
    company_name: z.string().trim().max(120),
    invite_code: z.string().trim().toLowerCase().max(16),
    client_type: z.enum(["individual", "business"]).default("individual"),
  })
  .superRefine((v, ctx) => {
    if (v.role === "client" && v.client_type === "business" && v.company_name.length < 2) {
      ctx.addIssue({ code: "custom", path: ["company_name"], message: "Enter your company name" });
    }
    if (v.role !== "hr") return;
    if (!v.invite_code && v.company_name.length < 2) {
      ctx.addIssue({ code: "custom", path: ["company_name"], message: "Enter your company name, or an invite code from a teammate" });
    }
    if (v.invite_code && !/^[0-9a-f]{8}$/.test(v.invite_code)) {
      ctx.addIssue({ code: "custom", path: ["invite_code"], message: "Invite codes are 8 characters (a-f, 0-9)" });
    }
  });
export type RegisterInput = z.input<typeof registerSchema>;

// Client-side validation for marketplace forms. The database repeats these rules; a server message is shown as-is.
import { z } from "zod";
import { CURRENCIES, PROJECT_CATEGORIES } from "./domain";

const optionalUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === "" || /^https?:\/\/\S+$/i.test(v), "Use a link that starts with http:// or https://")
  .transform((v) => (v === "" ? null : v));

const optionalText = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));

const listOfText = z
  .string()
  .max(500)
  .transform((v) =>
    Array.from(new Set(v.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean))).slice(0, 40),
  );

export const freelanceProfileSchema = z.object({
  headline: optionalText(140),
  summary: optionalText(2000),
  location: optionalText(120),
  years_experience: z.coerce.number().min(0, "Enter 0 or more").max(60, "At most 60 years").nullable(),
  languages: listOfText,
  linkedin_url: optionalUrl,
  specializations: listOfText,
  industries: listOfText,
  hiring_categories: z.array(z.enum(["technical", "non_technical"])).default([]),
  geo_coverage: listOfText,
  fee_expectation: optionalText(500),
  bonus_structure: z.enum(["fixed", "percentage", "either"]),
  availability: z.enum(["available", "limited", "unavailable"]),
});
export type FreelanceProfileInput = z.infer<typeof freelanceProfileSchema>;

export const recruiterCandidateSchema = z.object({
  full_name: z.string().trim().min(2, "Enter the candidate's name").max(120),
  email: z.string().trim().max(200).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email").transform((v) => (v === "" ? null : v)),
  phone: optionalText(30),
  headline: optionalText(140),
  summary: optionalText(2000),
  location: optionalText(120),
  years_experience: z.coerce.number().min(0).max(60).nullable(),
  skills: listOfText,
  role_category: z.enum(["technical", "non_technical"]).nullable(),
  specialization: optionalText(120),
  current_ctc_lpa: z.coerce.number().min(0).max(1000).nullable(),
  expected_ctc_lpa: z.coerce.number().min(0).max(1000).nullable(),
  notice_period_days: z.coerce.number().int().min(0).max(365).nullable(),
  availability: z.enum(["immediate", "available", "notice_period", "not_available"]),
});
export type RecruiterCandidateInput = z.infer<typeof recruiterCandidateSchema>;

export const requirementSchema = z
  .object({
    title: z.string().trim().min(3, "Enter a job title").max(120),
    description: z.string().trim().max(8000),
    required_skills: listOfText,
    min_years: z.coerce.number().min(0).max(60).nullable(),
    max_years: z.coerce.number().min(0).max(60).nullable(),
    salary_min_lpa: z.coerce.number().min(0).max(1000).nullable(),
    salary_max_lpa: z.coerce.number().min(0).max(1000).nullable(),
    location: optionalText(120),
    work_mode: z.enum(["onsite", "hybrid", "remote"]),
    employment_type: z.enum(["full_time", "part_time", "contract", "intern"]),
    vacancies: z.coerce.number().int().min(1, "At least one vacancy").max(500),
    urgency: z.enum(["low", "normal", "high", "critical"]),
    interview_process: z.string().trim().max(2000),
    bonus_type: z.enum(["fixed", "percentage"]),
    bonus_fixed_inr: z.coerce.number().int().min(0).nullable(),
    bonus_percent: z.coerce.number().min(0).max(100).nullable(),
    bonus_eligibility: z.string().trim().max(2000),
    bonus_retention_days: z.coerce.number().int().min(0).max(365),
    payment_terms: z.string().trim().max(1000),
    deadline: z.string().trim().min(1, "Set a deadline").transform((v) => new Date(v).toISOString()),
  })
  .superRefine((v, ctx) => {
    if (v.bonus_type === "fixed" && v.bonus_fixed_inr == null) {
      ctx.addIssue({ code: "custom", path: ["bonus_fixed_inr"], message: "Enter the fixed bonus in INR" });
    }
    if (v.bonus_type === "percentage" && v.bonus_percent == null) {
      ctx.addIssue({ code: "custom", path: ["bonus_percent"], message: "Enter the bonus percentage" });
    }
    if (v.min_years != null && v.max_years != null && v.max_years < v.min_years) {
      ctx.addIssue({ code: "custom", path: ["max_years"], message: "Maximum must be at least the minimum" });
    }
    if (v.salary_min_lpa != null && v.salary_max_lpa != null && v.salary_max_lpa < v.salary_min_lpa) {
      ctx.addIssue({ code: "custom", path: ["salary_max_lpa"], message: "Maximum must be at least the minimum" });
    }
  });
export type RequirementInput = z.infer<typeof requirementSchema>;

export const clientProfileSchema = z
  .object({
    client_type: z.enum(["individual", "business"]),
    display_name: z.string().trim().min(2, "Enter your name").max(120),
    company_name: optionalText(120),
    website: optionalUrl,
    industry: optionalText(80),
    location: optionalText(120),
    contact_name: optionalText(120),
    contact_email: z.string().trim().max(200).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email").transform((v) => (v === "" ? null : v)),
    contact_phone: optionalText(30),
  })
  .superRefine((v, ctx) => {
    if (v.client_type === "business" && !v.company_name) {
      ctx.addIssue({ code: "custom", path: ["company_name"], message: "Business clients need a company name" });
    }
  });
export type ClientProfileInput = z.infer<typeof clientProfileSchema>;

export const projectSchema = z
  .object({
    title: z.string().trim().min(3, "Enter a project title").max(140),
    overview: z.string().trim().min(10, "Describe the project in a few sentences").max(3000),
    requirements: z.string().trim().max(10000),
    category: z.enum(PROJECT_CATEGORIES),
    industry: optionalText(80),
    technologies: listOfText,
    deliverables: z.string().trim().max(3000),
    scope: z.string().trim().max(5000),
    budget_min: z.coerce.number().min(0, "Budget cannot be negative").nullable(),
    budget_max: z.coerce.number().min(0).nullable(),
    currency: z.enum(CURRENCIES),
    start_date: z.string().trim().transform((v) => (v === "" ? null : v)).nullable(),
    end_date: z.string().trim().transform((v) => (v === "" ? null : v)).nullable(),
    duration_weeks: z.coerce.number().int().min(1).max(260).nullable(),
    team_size: z.coerce.number().int().min(1).max(500).nullable(),
    location: optionalText(120),
    work_mode: z.enum(["remote", "onsite", "hybrid"]),
    nda_required: z.boolean(),
    proposal_deadline: z.string().trim().transform((v) => (v === "" ? null : new Date(v).toISOString())).nullable(),
    visibility: z.enum(["public", "unlisted"]),
  })
  .superRefine((v, ctx) => {
    if (v.budget_min != null && v.budget_max != null && v.budget_max < v.budget_min) {
      ctx.addIssue({ code: "custom", path: ["budget_max"], message: "Maximum must be at least the minimum" });
    }
    if (v.start_date && v.end_date && v.end_date < v.start_date) {
      ctx.addIssue({ code: "custom", path: ["end_date"], message: "End date must be after the start date" });
    }
  });
export type ProjectInput = z.infer<typeof projectSchema>;

export const milestoneSchema = z.object({
  title: z.string().trim().min(1, "Name the milestone").max(200),
  description: z.string().trim().max(2000),
  amount: z.coerce.number().min(0, "Amount cannot be negative"),
  due_date: z.string().trim().transform((v) => (v === "" ? null : v)).nullable(),
});

export const proposalSchema = z.object({
  price: z.coerce.number().min(0, "Enter the price").nullable(),
  currency: z.enum(CURRENCIES),
  timeline_weeks: z.coerce.number().int().min(1, "Enter the timeline in weeks").max(260).nullable(),
  proposed_start: z.string().trim().transform((v) => (v === "" ? null : v)).nullable(),
  understanding: z.string().trim().max(3000),
  solution: z.string().trim().max(5000),
  technical_approach: z.string().trim().max(5000),
  scope: z.string().trim().max(5000),
  deliverables: z.string().trim().max(3000),
  relevant_experience: z.string().trim().max(3000),
  payment_schedule: z.string().trim().max(2000),
  assumptions: z.string().trim().max(3000),
  exclusions: z.string().trim().max(3000),
  valid_until: z.string().trim().transform((v) => (v === "" ? null : v)).nullable(),
  milestones: z.array(milestoneSchema).max(20),
});
export type ProposalInput = z.infer<typeof proposalSchema>;

export const meetingSchema = z.object({
  scheduled_at: z.string().trim().min(1, "Choose a date and time").transform((v) => new Date(v).toISOString()),
  time_zone: z.string().trim().min(1).max(64),
  agenda: z.string().trim().max(2000),
  meeting_link: z.string().trim().max(300).refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Meeting links must start with https://").transform((v) => (v === "" ? null : v)),
});

export const reviewSchema = z.object({
  overall: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(2000),
});

// Form model for a job opening: string-based form values, zod validation, and the payload sent to api.ts.
import type { OpeningPayload } from "@/lib/hiring/api";
import { openingSchema } from "@/lib/hiring/schemas";
import type { JobOpening } from "@/lib/hiring/types";
import { zodErrors } from "./shared";

export interface OpeningFormValues {
  title: string;
  description: string;
  location: string;
  employment_type: string;
  work_mode: string;
  min_years: string;
  max_years: string;
  salary_min_lpa: string;
  salary_max_lpa: string;
  skills: string;
  referral_bonus_inr: string;
  openings_count: string;
  status: string;
}

export const EMPTY_OPENING: OpeningFormValues = {
  title: "",
  description: "",
  location: "",
  employment_type: "full_time",
  work_mode: "onsite",
  min_years: "",
  max_years: "",
  salary_min_lpa: "",
  salary_max_lpa: "",
  skills: "",
  referral_bonus_inr: "0",
  openings_count: "1",
  status: "draft",
};

export function openingToForm(o: JobOpening): OpeningFormValues {
  return {
    title: o.title,
    description: o.description,
    location: o.location ?? "",
    employment_type: o.employment_type,
    work_mode: o.work_mode,
    min_years: o.min_years?.toString() ?? "",
    max_years: o.max_years?.toString() ?? "",
    salary_min_lpa: o.salary_min_lpa?.toString() ?? "",
    salary_max_lpa: o.salary_max_lpa?.toString() ?? "",
    skills: o.skills.join(", "),
    referral_bonus_inr: String(o.referral_bonus_inr),
    openings_count: String(o.openings_count),
    status: o.status,
  };
}

export type ParsedOpening = Omit<OpeningPayload, "company_id">;

/** Validates the form with `openingSchema`. Returns a payload (without company_id) or per-field messages. */
export function parseOpening(values: OpeningFormValues): { ok: true; data: ParsedOpening } | { ok: false; errors: Record<string, string> } {
  const parsed = openingSchema.safeParse(values);
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error.issues) };
  const d = parsed.data;
  return {
    ok: true,
    data: {
      title: d.title,
      description: d.description,
      location: d.location,
      employment_type: d.employment_type,
      work_mode: d.work_mode,
      min_years: d.min_years,
      max_years: d.max_years,
      salary_min_lpa: d.salary_min_lpa,
      salary_max_lpa: d.salary_max_lpa,
      skills: d.skills,
      referral_bonus_inr: d.referral_bonus_inr,
      openings_count: d.openings_count,
      status: d.status,
    },
  };
}

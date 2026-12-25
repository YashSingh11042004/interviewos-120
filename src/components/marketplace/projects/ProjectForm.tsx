"use client";
import { SelectField, TextAreaField, TextField, zodErrors } from "@/components/portal/hr/shared";
import { CATEGORY_LABEL, CURRENCIES, PROJECT_CATEGORIES } from "@/lib/marketplace/domain";
import type { ProjectRow } from "@/lib/marketplace/api";
import { projectSchema, type ProjectInput } from "@/lib/marketplace/schemas";

export interface ProjectFormValues {
  title: string;
  overview: string;
  requirements: string;
  category: string;
  industry: string;
  technologies: string;
  deliverables: string;
  scope: string;
  budget_min: string;
  budget_max: string;
  currency: string;
  start_date: string;
  end_date: string;
  duration_weeks: string;
  team_size: string;
  location: string;
  work_mode: string;
  nda_required: boolean;
  proposal_deadline: string;
  visibility: string;
}

export const EMPTY_PROJECT: ProjectFormValues = {
  title: "", overview: "", requirements: "", category: "web_app", industry: "", technologies: "",
  deliverables: "", scope: "", budget_min: "", budget_max: "", currency: "INR", start_date: "", end_date: "",
  duration_weeks: "", team_size: "", location: "", work_mode: "remote", nda_required: false,
  proposal_deadline: "", visibility: "public",
};

/** ISO timestamp -> value for a datetime-local input (local time). */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function projectFromRow(row: ProjectRow): ProjectFormValues {
  return {
    title: row.title ?? "",
    overview: row.overview ?? "",
    requirements: row.requirements ?? "",
    category: row.category,
    industry: row.industry ?? "",
    technologies: (row.technologies ?? []).join(", "),
    deliverables: row.deliverables ?? "",
    scope: row.scope ?? "",
    budget_min: row.budget_min == null ? "" : String(row.budget_min),
    budget_max: row.budget_max == null ? "" : String(row.budget_max),
    currency: row.currency,
    start_date: row.start_date ?? "",
    end_date: row.end_date ?? "",
    duration_weeks: row.duration_weeks == null ? "" : String(row.duration_weeks),
    team_size: row.team_size == null ? "" : String(row.team_size),
    location: row.location ?? "",
    work_mode: row.work_mode,
    nda_required: row.nda_required,
    proposal_deadline: toLocalInput(row.proposal_deadline),
    visibility: row.visibility,
  };
}

/** Form strings -> schema input. Empty numeric and date fields become null, never 0. */
export function toProjectInput(v: ProjectFormValues): unknown {
  const nul = (s: string) => (s.trim() === "" ? null : s);
  return {
    ...v,
    industry: v.industry,
    budget_min: nul(v.budget_min),
    budget_max: nul(v.budget_max),
    duration_weeks: nul(v.duration_weeks),
    team_size: nul(v.team_size),
    start_date: nul(v.start_date),
    end_date: nul(v.end_date),
    proposal_deadline: nul(v.proposal_deadline),
  };
}

export type ProjectValidation =
  | { ok: true; data: ProjectInput; errors: Record<string, string> }
  | { ok: false; data: null; errors: Record<string, string> };

export function validateProject(v: ProjectFormValues): ProjectValidation {
  const parsed = projectSchema.safeParse(toProjectInput(v));
  if (parsed.success) return { ok: true, data: parsed.data, errors: {} };
  return { ok: false, data: null, errors: zodErrors(parsed.error.issues) };
}

export const STEP_FIELDS: Record<1 | 2 | 3, (keyof ProjectFormValues)[]> = {
  1: ["title", "overview", "category", "industry", "technologies"],
  2: ["requirements", "deliverables", "scope", "nda_required"],
  3: ["budget_min", "budget_max", "currency", "start_date", "end_date", "duration_weeks", "team_size", "location", "work_mode", "proposal_deadline", "visibility"],
};

interface Props {
  values: ProjectFormValues;
  set: <K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) => void;
  errors: Record<string, string>;
  step: 1 | 2 | 3 | 0; // 0 = every section (edit page)
  disabled?: boolean;
}

/** Project fields grouped by wizard step. step 0 renders all groups for the edit page. */
export function ProjectFields({ values, set, errors, step, disabled }: Props) {
  const show = (n: 1 | 2 | 3) => step === 0 || step === n;
  return (
    <div className="space-y-6">
      {show(1) && (
        <fieldset className="grid gap-4 sm:grid-cols-2" disabled={disabled}>
          <legend className="mb-2 text-sm font-semibold sm:col-span-2">Basics</legend>
          <div className="sm:col-span-2">
            <TextField id="pf-title" label="Project title" maxLength={140} value={values.title} onChange={(e) => set("title", e.target.value)} error={errors.title} required />
          </div>
          <div className="sm:col-span-2">
            <TextAreaField id="pf-overview" label="Project overview" rows={4} maxLength={3000} value={values.overview} onChange={(e) => set("overview", e.target.value)} error={errors.overview} hint="What you want built and why, in a few sentences." required />
          </div>
          <SelectField id="pf-category" label="Category" value={values.category} onChange={(e) => set("category", e.target.value)} error={errors.category}>
            {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </SelectField>
          <TextField id="pf-industry" label="Industry" maxLength={80} value={values.industry} onChange={(e) => set("industry", e.target.value)} error={errors.industry} />
          <div className="sm:col-span-2">
            <TextField id="pf-tech" label="Required technologies or capabilities" maxLength={500} value={values.technologies} onChange={(e) => set("technologies", e.target.value)} error={errors.technologies} hint="Comma separated, for example: react, postgres, aws" />
          </div>
        </fieldset>
      )}
      {show(2) && (
        <fieldset className="grid gap-4" disabled={disabled}>
          <legend className="mb-2 text-sm font-semibold">Requirements and scope</legend>
          <TextAreaField id="pf-requirements" label="Detailed requirements" rows={6} maxLength={10000} value={values.requirements} onChange={(e) => set("requirements", e.target.value)} error={errors.requirements} />
          <TextAreaField id="pf-deliverables" label="Expected deliverables" rows={3} maxLength={3000} value={values.deliverables} onChange={(e) => set("deliverables", e.target.value)} error={errors.deliverables} />
          <TextAreaField id="pf-scope" label="Project scope (in and out)" rows={4} maxLength={5000} value={values.scope} onChange={(e) => set("scope", e.target.value)} error={errors.scope} />
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-accent" checked={values.nda_required} onChange={(e) => set("nda_required", e.target.checked)} />
            <span>
              <span className="font-medium">An NDA is required before work starts</span>
              <span className="block text-xs text-muted">Shown to bidders as a requirement. Confidential files are visible only to shortlisted companies.</span>
            </span>
          </label>
        </fieldset>
      )}
      {show(3) && (
        <fieldset className="grid gap-4 sm:grid-cols-2" disabled={disabled}>
          <legend className="mb-2 text-sm font-semibold sm:col-span-2">Budget, timeline and visibility</legend>
          <TextField id="pf-bmin" label="Budget minimum" type="number" min={0} step="any" inputMode="decimal" value={values.budget_min} onChange={(e) => set("budget_min", e.target.value)} error={errors.budget_min} />
          <TextField id="pf-bmax" label="Budget maximum" type="number" min={0} step="any" inputMode="decimal" value={values.budget_max} onChange={(e) => set("budget_max", e.target.value)} error={errors.budget_max} />
          <SelectField id="pf-currency" label="Currency" value={values.currency} onChange={(e) => set("currency", e.target.value)} error={errors.currency}>
            {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </SelectField>
          <TextField id="pf-duration" label="Duration (weeks)" type="number" min={1} max={260} inputMode="numeric" value={values.duration_weeks} onChange={(e) => set("duration_weeks", e.target.value)} error={errors.duration_weeks} />
          <TextField id="pf-start" label="Expected start date" type="date" value={values.start_date} onChange={(e) => set("start_date", e.target.value)} error={errors.start_date} />
          <TextField id="pf-end" label="Expected completion date" type="date" value={values.end_date} onChange={(e) => set("end_date", e.target.value)} error={errors.end_date} />
          <TextField id="pf-team" label="Team size needed (optional)" type="number" min={1} max={500} inputMode="numeric" value={values.team_size} onChange={(e) => set("team_size", e.target.value)} error={errors.team_size} />
          <SelectField id="pf-mode" label="Work mode" value={values.work_mode} onChange={(e) => set("work_mode", e.target.value)} error={errors.work_mode}>
            <option value="remote">Remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">On-site</option>
          </SelectField>
          <TextField id="pf-location" label="Client location" maxLength={120} value={values.location} onChange={(e) => set("location", e.target.value)} error={errors.location} />
          <TextField id="pf-deadline" label="Proposal deadline" type="datetime-local" value={values.proposal_deadline} onChange={(e) => set("proposal_deadline", e.target.value)} error={errors.proposal_deadline} hint="Companies can submit or revise until this time." />
          <SelectField id="pf-visibility" label="Project visibility" value={values.visibility} onChange={(e) => set("visibility", e.target.value)} error={errors.visibility}>
            <option value="public">Public: verified companies can find and bid</option>
            <option value="unlisted">Unlisted: hidden from the marketplace</option>
          </SelectField>
        </fieldset>
      )}
    </div>
  );
}

export function ProjectReview({ values }: { values: ProjectFormValues }) {
  const rows: [string, string][] = [
    ["Title", values.title], ["Category", CATEGORY_LABEL[values.category as keyof typeof CATEGORY_LABEL] ?? values.category],
    ["Budget", [values.budget_min, values.budget_max].filter(Boolean).join(" to ") + (values.budget_min || values.budget_max ? ` ${values.currency}` : "not set")],
    ["Duration", values.duration_weeks ? `${values.duration_weeks} weeks` : "not set"],
    ["Proposal deadline", values.proposal_deadline ? new Date(values.proposal_deadline).toLocaleString("en-IN") : "not set"],
    ["Visibility", values.visibility === "public" ? "Public" : "Unlisted"],
  ];
  return (
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      {rows.map(([k, v]) => (
        <div key={k} className="rounded-lg border border-line px-3 py-2">
          <dt className="text-xs text-muted">{k}</dt>
          <dd className="font-medium">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

"use client";
import { useState, type FormEvent } from "react";
import { Btn } from "@/components/ui";
import { ErrorAlert, SelectField, TextAreaField, TextField, errorMessage, sectionCls, zodErrors } from "@/components/portal/hr/shared";
import { requirementSchema, type RequirementInput } from "@/lib/marketplace/schemas";
import type { Requirement } from "@/lib/marketplace/api";

type Values = Record<string, string>;

const EMPTY: Values = {
  title: "", description: "", required_skills: "", min_years: "", max_years: "", salary_min_lpa: "", salary_max_lpa: "",
  location: "", work_mode: "remote", employment_type: "full_time", vacancies: "1", urgency: "normal",
  interview_process: "", bonus_type: "percentage", bonus_fixed_inr: "", bonus_percent: "", bonus_eligibility: "",
  bonus_retention_days: "0", payment_terms: "", deadline: "",
};

const str = (v: unknown) => (v == null ? "" : String(v));

/** Converts a saved requirement into form values. */
export function requirementToValues(r: Requirement): Values {
  return {
    title: r.title, description: r.description, required_skills: (r.required_skills ?? []).join(", "),
    min_years: str(r.min_years), max_years: str(r.max_years), salary_min_lpa: str(r.salary_min_lpa), salary_max_lpa: str(r.salary_max_lpa),
    location: str(r.location), work_mode: r.work_mode ?? "remote", employment_type: r.employment_type ?? "full_time",
    vacancies: str(r.vacancies), urgency: r.urgency, interview_process: r.interview_process,
    bonus_type: r.bonus_type, bonus_fixed_inr: str(r.bonus_fixed_inr), bonus_percent: str(r.bonus_percent),
    bonus_eligibility: r.bonus_eligibility, bonus_retention_days: str(r.bonus_retention_days), payment_terms: r.payment_terms,
    deadline: r.deadline ? new Date(r.deadline).toISOString().slice(0, 16) : "",
  };
}

const blankToNull = (v: string) => (v.trim() === "" ? null : v);

/** Parses form values with the shared schema. Returns errors per field or the typed input. */
export function parseRequirement(values: Values): { ok: true; data: RequirementInput } | { ok: false; errors: Record<string, string> } {
  const payload = {
    ...values,
    min_years: blankToNull(values.min_years), max_years: blankToNull(values.max_years),
    salary_min_lpa: blankToNull(values.salary_min_lpa), salary_max_lpa: blankToNull(values.salary_max_lpa),
    bonus_fixed_inr: blankToNull(values.bonus_fixed_inr), bonus_percent: blankToNull(values.bonus_percent),
    location: values.location,
  };
  const parsed = requirementSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error.issues) };
  return { ok: true, data: parsed.data };
}

interface Props {
  initial?: Values;
  bonusLocked?: boolean;
  submitLabel: string;
  onSubmit: (data: RequirementInput) => Promise<void>;
}

export function RequirementForm({ initial, bonusLocked = false, submitLabel, onSubmit }: Props) {
  const [values, setValues] = useState<Values>(initial ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const bonusFieldProps = { disabled: busy || bonusLocked, hint: bonusLocked ? "Bonus terms are fixed after the first submission." : undefined };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const result = parseRequirement(values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await onSubmit(result.data);
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className={`${sectionCls} grid gap-4 sm:grid-cols-2`} aria-label="Requirement form">
      <div className="sm:col-span-2">
        <TextField id="rq-title" label="Job title" value={values.title} onChange={set("title")} error={errors.title} disabled={busy} maxLength={120} required />
      </div>
      <div className="sm:col-span-2">
        <TextAreaField id="rq-description" label="Job description" rows={5} value={values.description} onChange={set("description")} error={errors.description} disabled={busy} maxLength={8000} />
      </div>
      <TextField id="rq-skills" label="Required skills (comma separated)" value={values.required_skills} onChange={set("required_skills")} error={errors.required_skills} disabled={busy} />
      <TextField id="rq-location" label="Location" value={values.location} onChange={set("location")} error={errors.location} disabled={busy} maxLength={120} />
      <TextField id="rq-min-years" label="Minimum experience (years)" type="number" min={0} max={60} step="any" value={values.min_years} onChange={set("min_years")} error={errors.min_years} disabled={busy} />
      <TextField id="rq-max-years" label="Maximum experience (years)" type="number" min={0} max={60} step="any" value={values.max_years} onChange={set("max_years")} error={errors.max_years} disabled={busy} />
      <TextField id="rq-sal-min" label="Minimum salary (LPA)" type="number" min={0} step="any" value={values.salary_min_lpa} onChange={set("salary_min_lpa")} error={errors.salary_min_lpa} disabled={busy} />
      <TextField id="rq-sal-max" label="Maximum salary (LPA)" type="number" min={0} step="any" value={values.salary_max_lpa} onChange={set("salary_max_lpa")} error={errors.salary_max_lpa} disabled={busy} />
      <SelectField id="rq-mode" label="Work mode" value={values.work_mode} onChange={set("work_mode")} error={errors.work_mode} disabled={busy}>
        <option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="onsite">On-site</option>
      </SelectField>
      <SelectField id="rq-type" label="Employment type" value={values.employment_type} onChange={set("employment_type")} error={errors.employment_type} disabled={busy}>
        <option value="full_time">Full time</option><option value="part_time">Part time</option><option value="contract">Contract</option><option value="intern">Intern</option>
      </SelectField>
      <TextField id="rq-vacancies" label="Number of vacancies" type="number" min={1} max={500} value={values.vacancies} onChange={set("vacancies")} error={errors.vacancies} disabled={busy} />
      <SelectField id="rq-urgency" label="Hiring urgency" value={values.urgency} onChange={set("urgency")} error={errors.urgency} disabled={busy}>
        <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="critical">Critical</option>
      </SelectField>
      <div className="sm:col-span-2">
        <TextAreaField id="rq-process" label="Interview process" rows={3} value={values.interview_process} onChange={set("interview_process")} error={errors.interview_process} disabled={busy} maxLength={2000} />
      </div>
      <SelectField id="rq-bonus-type" label="Recruiter bonus type" value={values.bonus_type} onChange={set("bonus_type")} error={errors.bonus_type} {...bonusFieldProps}>
        <option value="percentage">Percentage of agreed annual CTC</option><option value="fixed">Fixed amount (INR)</option>
      </SelectField>
      {values.bonus_type === "fixed" ? (
        <TextField id="rq-bonus-fixed" label="Fixed bonus (INR)" type="number" min={0} value={values.bonus_fixed_inr} onChange={set("bonus_fixed_inr")} error={errors.bonus_fixed_inr} {...bonusFieldProps} />
      ) : (
        <TextField id="rq-bonus-pct" label="Bonus percentage" type="number" min={0} max={100} step="any" value={values.bonus_percent} onChange={set("bonus_percent")} error={errors.bonus_percent} {...bonusFieldProps} />
      )}
      <div className="sm:col-span-2">
        <TextAreaField id="rq-eligibility" label="Bonus eligibility conditions" rows={2} value={values.bonus_eligibility} onChange={set("bonus_eligibility")} error={errors.bonus_eligibility} {...bonusFieldProps} maxLength={2000} />
      </div>
      <TextField id="rq-retention" label="Retention period before bonus is eligible (days)" type="number" min={0} max={365} value={values.bonus_retention_days} onChange={set("bonus_retention_days")} error={errors.bonus_retention_days} {...bonusFieldProps} />
      <TextField id="rq-deadline" label="Submission deadline" type="datetime-local" value={values.deadline} onChange={set("deadline")} error={errors.deadline} disabled={busy} />
      <div className="sm:col-span-2">
        <TextAreaField id="rq-payment" label="Payment terms" rows={2} value={values.payment_terms} onChange={set("payment_terms")} error={errors.payment_terms} disabled={busy} maxLength={1000} />
      </div>
      <div className="sm:col-span-2 space-y-2">
        <ErrorAlert message={formError} />
        <Btn type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</Btn>
      </div>
    </form>
  );
}

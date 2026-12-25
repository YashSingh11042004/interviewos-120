"use client";
import { useState, type FormEvent } from "react";
import { Btn } from "@/components/ui";
import { ErrorAlert, SelectField, TextAreaField, TextField, errorMessage, sectionCls, zodErrors } from "@/components/portal/hr/shared";
import { recruiterCandidateSchema, type RecruiterCandidateInput } from "@/lib/marketplace/schemas";
import type { RecruiterCandidate } from "@/lib/marketplace/api";

type Values = Record<string, string>;
const EMPTY: Values = {
  full_name: "", email: "", phone: "", headline: "", summary: "", location: "", years_experience: "", skills: "",
  role_category: "", specialization: "", current_ctc_lpa: "", expected_ctc_lpa: "", notice_period_days: "", availability: "available",
};
const str = (v: unknown) => (v == null ? "" : String(v));

export function candidateToValues(c: RecruiterCandidate): Values {
  return {
    full_name: c.full_name, email: c.email ?? "", phone: c.phone ?? "", headline: c.headline ?? "", summary: c.summary ?? "",
    location: c.location ?? "", years_experience: str(c.years_experience), skills: (c.skills ?? []).join(", "),
    role_category: c.role_category ?? "", specialization: c.specialization ?? "", current_ctc_lpa: str(c.current_ctc_lpa),
    expected_ctc_lpa: str(c.expected_ctc_lpa), notice_period_days: str(c.notice_period_days), availability: c.availability,
  };
}

const blank = (v: string) => (v.trim() === "" ? null : v);

export function parseCandidate(values: Values): { ok: true; data: RecruiterCandidateInput } | { ok: false; errors: Record<string, string> } {
  const parsed = recruiterCandidateSchema.safeParse({
    ...values,
    role_category: blank(values.role_category),
    years_experience: blank(values.years_experience),
    current_ctc_lpa: blank(values.current_ctc_lpa),
    expected_ctc_lpa: blank(values.expected_ctc_lpa),
    notice_period_days: blank(values.notice_period_days),
  });
  if (!parsed.success) return { ok: false, errors: zodErrors(parsed.error.issues) };
  return { ok: true, data: parsed.data };
}

export function CandidateForm({ initial, submitLabel, onSubmit }: {
  initial?: Values;
  submitLabel: string;
  onSubmit: (data: RecruiterCandidateInput) => Promise<void>;
}) {
  const [values, setValues] = useState<Values>(initial ?? EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: string) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const result = parseCandidate(values);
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
    <form onSubmit={submit} noValidate className={`${sectionCls} grid gap-4 sm:grid-cols-2`} aria-label="Candidate form">
      <TextField id="cd-name" label="Full name" value={values.full_name} onChange={set("full_name")} error={errors.full_name} disabled={busy} maxLength={120} required />
      <TextField id="cd-email" label="Email (used to match duplicates)" type="email" value={values.email} onChange={set("email")} error={errors.email} disabled={busy} />
      <TextField id="cd-phone" label="Phone (private to you)" value={values.phone} onChange={set("phone")} error={errors.phone} disabled={busy} />
      <TextField id="cd-location" label="Location" value={values.location} onChange={set("location")} error={errors.location} disabled={busy} />
      <div className="sm:col-span-2">
        <TextField id="cd-headline" label="Headline" value={values.headline} onChange={set("headline")} error={errors.headline} disabled={busy} maxLength={140} />
      </div>
      <div className="sm:col-span-2">
        <TextAreaField id="cd-summary" label="Summary" rows={3} value={values.summary} onChange={set("summary")} error={errors.summary} disabled={busy} maxLength={2000} />
      </div>
      <TextField id="cd-skills" label="Skills (comma separated)" value={values.skills} onChange={set("skills")} error={errors.skills} disabled={busy} />
      <TextField id="cd-exp" label="Years of experience" type="number" min={0} max={60} step="any" value={values.years_experience} onChange={set("years_experience")} error={errors.years_experience} disabled={busy} />
      <SelectField id="cd-role" label="Hiring category" value={values.role_category} onChange={set("role_category")} error={errors.role_category} disabled={busy}>
        <option value="">Not set</option><option value="technical">Technical</option><option value="non_technical">Non-technical</option>
      </SelectField>
      <TextField id="cd-spec" label="Specialization" value={values.specialization} onChange={set("specialization")} error={errors.specialization} disabled={busy} />
      <TextField id="cd-cur" label="Current CTC (LPA)" type="number" min={0} step="any" value={values.current_ctc_lpa} onChange={set("current_ctc_lpa")} error={errors.current_ctc_lpa} disabled={busy} />
      <TextField id="cd-exp-ctc" label="Expected CTC (LPA)" type="number" min={0} step="any" value={values.expected_ctc_lpa} onChange={set("expected_ctc_lpa")} error={errors.expected_ctc_lpa} disabled={busy} />
      <TextField id="cd-notice" label="Notice period (days)" type="number" min={0} max={365} value={values.notice_period_days} onChange={set("notice_period_days")} error={errors.notice_period_days} disabled={busy} />
      <SelectField id="cd-avail" label="Availability" value={values.availability} onChange={set("availability")} error={errors.availability} disabled={busy}>
        <option value="immediate">Immediate</option><option value="available">Available</option><option value="notice_period">Serving notice</option><option value="not_available">Not available</option>
      </SelectField>
      <div className="sm:col-span-2 space-y-2">
        <ErrorAlert message={formError} />
        <Btn type="submit" variant="primary" disabled={busy}>{busy ? "Saving…" : submitLabel}</Btn>
      </div>
    </form>
  );
}

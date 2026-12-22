"use client";
import { useState } from "react";
import { Btn, Card, H } from "@/components/ui";
import { saveOpening } from "@/lib/hiring/api";
import { ErrorAlert, SelectField, TextAreaField, TextField, errorMessage } from "./shared";
import { parseOpening, type OpeningFormValues } from "./openingModel";

const EMPLOYMENT: [string, string][] = [
  ["full_time", "Full time"],
  ["part_time", "Part time"],
  ["contract", "Contract"],
  ["intern", "Internship"],
];
const WORK_MODE: [string, string][] = [
  ["onsite", "On site"],
  ["hybrid", "Hybrid"],
  ["remote", "Remote"],
];
const STATUS: [string, string][] = [
  ["draft", "Draft (only you see it)"],
  ["open", "Open (visible to candidates)"],
  ["paused", "Paused"],
  ["closed", "Closed"],
];

interface Props {
  companyId: string;
  /** Null creates a new opening. */
  openingId: string | null;
  initial: OpeningFormValues;
  verified: boolean;
  onSaved: (id: string) => void;
  onCancel: () => void;
}

export function OpeningForm({ companyId, openingId, initial, verified, onSaved, onCancel }: Props) {
  const [values, setValues] = useState<OpeningFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof OpeningFormValues) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const result = parseOpening(values);
    if (!result.ok) {
      setErrors(result.errors);
      setFormError("Fix the highlighted fields and save again.");
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const id = await saveOpening(openingId, { company_id: companyId, ...result.data });
      onSaved(id);
    } catch (err) {
      // The database rejects status = open for unverified companies. Its message is shown as-is.
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <H>{openingId ? "Edit opening" : "New opening"}</H>

      {!verified && (
        <p className="mb-4 rounded-lg border border-warn/40 bg-warn/10 px-3 py-2 text-sm text-warn">
          Your company is not verified yet. You can save this role as a draft. It cannot go open, and candidates cannot see it, until the platform verifies your company.
        </p>
      )}

      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2" aria-label={openingId ? "Edit opening" : "New opening"}>
        <div className="sm:col-span-2">
          <TextField id="op-title" label="Job title" value={values.title} onChange={set("title")} error={errors.title} maxLength={120} required />
        </div>
        <div className="sm:col-span-2">
          <TextAreaField id="op-description" label="Description" rows={6} value={values.description} onChange={set("description")} error={errors.description} maxLength={8000} hint="Responsibilities, stack and what a good candidate looks like." />
        </div>
        <TextField id="op-location" label="Location" value={values.location} onChange={set("location")} error={errors.location} maxLength={120} />
        <SelectField id="op-work-mode" label="Work mode" value={values.work_mode} onChange={set("work_mode")} error={errors.work_mode}>
          {WORK_MODE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </SelectField>
        <SelectField id="op-employment" label="Employment type" value={values.employment_type} onChange={set("employment_type")} error={errors.employment_type}>
          {EMPLOYMENT.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </SelectField>
        <TextField id="op-openings" label="Number of openings" type="number" min={1} max={500} step={1} inputMode="numeric" value={values.openings_count} onChange={set("openings_count")} error={errors.openings_count} />
        <TextField id="op-min-years" label="Minimum experience (years)" type="number" min={0} max={60} step="any" inputMode="decimal" value={values.min_years} onChange={set("min_years")} error={errors.min_years} />
        <TextField id="op-max-years" label="Maximum experience (years)" type="number" min={0} max={60} step="any" inputMode="decimal" value={values.max_years} onChange={set("max_years")} error={errors.max_years} />
        <TextField id="op-salary-min" label="Minimum salary (LPA)" type="number" min={0} max={1000} step="any" inputMode="decimal" value={values.salary_min_lpa} onChange={set("salary_min_lpa")} error={errors.salary_min_lpa} />
        <TextField id="op-salary-max" label="Maximum salary (LPA)" type="number" min={0} max={1000} step="any" inputMode="decimal" value={values.salary_max_lpa} onChange={set("salary_max_lpa")} error={errors.salary_max_lpa} />
        <div className="sm:col-span-2">
          <TextField
            id="op-skills"
            label="Skills"
            value={values.skills}
            onChange={set("skills")}
            error={errors.skills}
            hint="Comma separated, for example: React, Node.js, SQL. Used for the skill match score."
          />
        </div>
        <TextField
          id="op-bonus"
          label="Referral bonus (INR, paid to the recruiter who refers a candidate who is selected)"
          type="number"
          min={0}
          max={5000000}
          step={1}
          inputMode="numeric"
          value={values.referral_bonus_inr}
          onChange={set("referral_bonus_inr")}
          error={errors.referral_bonus_inr}
          hint="Enter 0 for no bonus."
        />
        <SelectField id="op-status" label="Status" value={values.status} onChange={set("status")} error={errors.status}>
          {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </SelectField>

        <div className="space-y-3 sm:col-span-2">
          <ErrorAlert message={formError} />
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" type="submit" disabled={busy}>
              {busy ? "Saving…" : openingId ? "Save changes" : "Create opening"}
            </Btn>
            <Btn type="button" variant="ghost" onClick={onCancel} disabled={busy}>
              Cancel
            </Btn>
          </div>
        </div>
      </form>
    </Card>
  );
}

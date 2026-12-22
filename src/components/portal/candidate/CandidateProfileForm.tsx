"use client";
import { useState, type FormEvent } from "react";
import { Btn, Card, H } from "@/components/ui";
import { saveCandidateProfile } from "@/lib/hiring/api";
import { candidateProfileSchema } from "@/lib/hiring/schemas";
import type { CandidateProfile } from "@/lib/hiring/types";
import { CheckField, TextAreaField, TextField } from "./FormControls";

/** Raw form state. Strings for every input; the schema turns them into typed values on save. */
export interface ProfileValues {
  headline: string;
  summary: string;
  location: string;
  years_experience: string;
  expected_ctc_lpa: string;
  skills: string;
  resume_url: string;
  linkedin_url: string;
  github_url: string;
  contact_email: string;
  open_to_work: boolean;
  discoverable: boolean;
}

type FieldErrors = Partial<Record<keyof ProfileValues, string>>;

export function toProfileValues(p: CandidateProfile | null): ProfileValues {
  return {
    headline: p?.headline ?? "",
    summary: p?.summary ?? "",
    location: p?.location ?? "",
    years_experience: p?.years_experience != null ? String(p.years_experience) : "",
    expected_ctc_lpa: p?.expected_ctc_lpa != null ? String(p.expected_ctc_lpa) : "",
    skills: (p?.skills ?? []).join(", "),
    resume_url: p?.resume_url ?? "",
    linkedin_url: p?.linkedin_url ?? "",
    github_url: p?.github_url ?? "",
    contact_email: p?.contact_email ?? "",
    open_to_work: p?.open_to_work ?? true,
    discoverable: p?.discoverable ?? false,
  };
}

function toFieldErrors(issues: { path: PropertyKey[]; message: string }[]): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in out)) out[key as keyof ProfileValues] = issue.message;
  }
  return out;
}

export function CandidateProfileForm({
  userId,
  initial,
  onSaved,
}: {
  userId: string;
  initial: CandidateProfile | null;
  onSaved?: () => void;
}) {
  const [values, setValues] = useState<ProfileValues>(() => toProfileValues(initial));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof ProfileValues>(key: K, value: ProfileValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setSaved(false);
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError("");
    setSaved(false);
    const parsed = candidateProfileSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(toFieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await saveCandidateProfile(userId, parsed.data);
      setSaved(true);
      onSaved?.();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Card className="grid gap-4 sm:grid-cols-2">
        <H>Basics</H>
        <div className="sm:col-span-2">
          <TextField
            label="Headline"
            hint="One line that describes what you do, e.g. Frontend engineer, React and TypeScript."
            maxLength={140}
            value={values.headline}
            disabled={busy}
            onChange={(e) => set("headline", e.target.value)}
            error={errors.headline}
          />
        </div>
        <TextField
          label="Location"
          maxLength={120}
          value={values.location}
          disabled={busy}
          onChange={(e) => set("location", e.target.value)}
          error={errors.location}
        />
        <TextField
          label="Years of experience"
          type="number"
          inputMode="decimal"
          min={0}
          max={60}
          step={0.5}
          value={values.years_experience}
          disabled={busy}
          onChange={(e) => set("years_experience", e.target.value)}
          error={errors.years_experience}
        />
        <TextField
          label="Expected CTC (LPA)"
          type="number"
          inputMode="decimal"
          min={0}
          step={0.5}
          hint="Optional. Lakhs per annum."
          value={values.expected_ctc_lpa}
          disabled={busy}
          onChange={(e) => set("expected_ctc_lpa", e.target.value)}
          error={errors.expected_ctc_lpa}
        />
        <div className="sm:col-span-2">
          <TextAreaField
            label="Summary"
            hint="A short summary of your experience and what you are looking for."
            rows={4}
            maxLength={2000}
            value={values.summary}
            disabled={busy}
            onChange={(e) => set("summary", e.target.value)}
            error={errors.summary}
          />
        </div>
        <div className="sm:col-span-2">
          <TextAreaField
            label="Skills"
            hint="Comma-separated, e.g. React, Node.js, SQL. Matched against role requirements."
            rows={2}
            value={values.skills}
            disabled={busy}
            onChange={(e) => set("skills", e.target.value)}
            error={errors.skills}
          />
        </div>
      </Card>

      <Card className="grid gap-4 sm:grid-cols-2">
        <H>Links and contact</H>
        <TextField
          label="Resume link"
          type="url"
          placeholder="https://"
          value={values.resume_url}
          disabled={busy}
          onChange={(e) => set("resume_url", e.target.value)}
          error={errors.resume_url}
        />
        <TextField
          label="LinkedIn"
          type="url"
          placeholder="https://"
          value={values.linkedin_url}
          disabled={busy}
          onChange={(e) => set("linkedin_url", e.target.value)}
          error={errors.linkedin_url}
        />
        <TextField
          label="GitHub"
          type="url"
          placeholder="https://"
          value={values.github_url}
          disabled={busy}
          onChange={(e) => set("github_url", e.target.value)}
          error={errors.github_url}
        />
        <TextField
          label="Contact email"
          type="email"
          autoComplete="email"
          hint="Optional. Leave blank to keep it private."
          value={values.contact_email}
          disabled={busy}
          onChange={(e) => set("contact_email", e.target.value)}
          error={errors.contact_email}
        />
      </Card>

      <Card className="space-y-4">
        <H>Visibility</H>
        <CheckField
          label="I am open to work"
          description="Mark this when you are actively looking for a role."
          checked={values.open_to_work}
          disabled={busy}
          onChange={(v) => set("open_to_work", v)}
        />
        <CheckField
          label="Make my profile discoverable to recruiters"
          description="HR recruiters can see your profile and nominate you to roles only while this is on. You can turn it off at any time."
          checked={values.discoverable}
          disabled={busy}
          onChange={(v) => set("discoverable", v)}
        />
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Btn variant="primary" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save profile"}
        </Btn>
        {saved && <p role="status" className="text-sm text-good">Saved.</p>}
        {formError && <p role="alert" className="text-sm text-bad">{formError}</p>}
      </div>
    </form>
  );
}

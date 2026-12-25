"use client";
// Shared form for creating and editing a vault candidate. Server rules are repeated in the database;
// any server message is shown as-is. The duplicate check runs before saving; the user must choose
// to keep a record separate and give a reason to override it.
import { useState } from "react";
import { z } from "zod";
import { Btn } from "@/components/ui";
import { ErrorAlert, errorMessage, sectionCls, TextAreaField, TextField, SelectField } from "@/components/portal/hr/shared";
import { findVaultDuplicates, saveVaultCandidate, type DuplicateMatch, type VaultCandidate, type VaultCandidateInput } from "@/lib/vault/api";
import { AVAILABILITY_LABEL, normalizeEmail, normalizePhoneDigits } from "@/lib/vault/domain";

const https = z.string().trim().max(300).refine((v) => v === "" || /^https:\/\/\S+$/.test(v), "Use a link that starts with https://");
const num = (max: number) => z.string().trim().refine((v) => v === "" || (Number(v) >= 0 && Number(v) <= max), `Enter a number from 0 to ${max}`);

const schema = z.object({
  full_name: z.string().trim().min(2, "Enter the candidate's full name").max(120),
  email: z.string().trim().max(254).refine((v) => v === "" || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), "Enter a valid email"),
  phone: z.string().trim().max(30).refine((v) => v === "" || ((normalizePhoneDigits(v)?.length ?? 0) >= 7 && (normalizePhoneDigits(v)?.length ?? 0) <= 15), "Enter a phone number with 7 to 15 digits"),
  current_city: z.string().trim().max(120),
  current_title: z.string().trim().max(120),
  current_company: z.string().trim().max(120),
  total_experience_years: num(60),
  relevant_experience_years: num(60),
  education: z.string().trim().max(500),
  skills: z.string().max(600),
  certifications: z.string().max(600),
  preferred_locations: z.string().max(600),
  notice_period_days: num(365),
  availability: z.enum(["immediate", "2_weeks", "1_month", "not_available", "unknown"]),
  linkedin_url: https,
  github_url: https,
  portfolio_url: https,
  source: z.string().trim().min(1, "Enter where this candidate came from").max(80),
  tags: z.string().max(300),
  internal_notes: z.string().max(4000),
  current_ctc_lpa: num(1000),
  expected_ctc_lpa: num(1000),
});

type Values = z.input<typeof schema>;

export function emptyValues(): Values {
  return {
    full_name: "", email: "", phone: "", current_city: "", current_title: "", current_company: "",
    total_experience_years: "", relevant_experience_years: "", education: "", skills: "", certifications: "",
    preferred_locations: "", notice_period_days: "", availability: "unknown", linkedin_url: "", github_url: "",
    portfolio_url: "", source: "manual", tags: "", internal_notes: "", current_ctc_lpa: "", expected_ctc_lpa: "",
  };
}

export function valuesFrom(c: VaultCandidate, comp: { current_ctc_lpa: number | null; expected_ctc_lpa: number | null } | null): Values {
  return {
    ...emptyValues(),
    full_name: c.full_name, email: c.email ?? "", phone: c.phone_digits ?? "", current_city: c.current_city ?? "",
    current_title: c.current_title ?? "", current_company: c.current_company ?? "",
    total_experience_years: c.total_experience_years?.toString() ?? "", relevant_experience_years: c.relevant_experience_years?.toString() ?? "",
    education: c.education ?? "", skills: c.skills.join(", "), certifications: c.certifications.join(", "),
    preferred_locations: c.preferred_locations.join(", "), notice_period_days: c.notice_period_days?.toString() ?? "",
    availability: c.availability as Values["availability"], linkedin_url: c.linkedin_url ?? "", github_url: c.github_url ?? "", portfolio_url: c.portfolio_url ?? "",
    source: c.source, tags: c.tags.join(", "), internal_notes: c.internal_notes,
    current_ctc_lpa: comp?.current_ctc_lpa?.toString() ?? "", expected_ctc_lpa: comp?.expected_ctc_lpa?.toString() ?? "",
  };
}

function toInput(v: z.infer<typeof schema>, showComp: boolean): VaultCandidateInput {
  const n = (s: string) => (s === "" ? null : Number(s));
  const out: VaultCandidateInput = {
    full_name: v.full_name,
    email: normalizeEmail(v.email) ?? "",
    phone: v.phone,
    current_city: v.current_city,
    current_title: v.current_title,
    current_company: v.current_company,
    total_experience_years: n(v.total_experience_years),
    relevant_experience_years: n(v.relevant_experience_years),
    education: v.education,
    skills: v.skills.split(",").map((s) => s.trim()).filter(Boolean),
    certifications: v.certifications.split(",").map((s) => s.trim()).filter(Boolean),
    preferred_locations: v.preferred_locations.split(",").map((s) => s.trim()).filter(Boolean),
    notice_period_days: n(v.notice_period_days),
    availability: v.availability,
    linkedin_url: v.linkedin_url,
    github_url: v.github_url,
    portfolio_url: v.portfolio_url,
    source: v.source,
    tags: v.tags.split(",").map((s) => s.trim()).filter(Boolean),
    internal_notes: v.internal_notes,
  };
  if (showComp) {
    out.current_ctc_lpa = n(v.current_ctc_lpa);
    out.expected_ctc_lpa = n(v.expected_ctc_lpa);
  }
  return out;
}

export function CandidateForm({
  candidateId, initial, showComp, onSaved, onCancel,
}: {
  candidateId: string | null;
  initial: Values;
  showComp: boolean;
  onSaved: (id: string) => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k: keyof Values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [k]: e.target.value }));

  const save = async (keepReason: string | null) => {
    setFormError(null);
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      const next: Partial<Record<keyof Values, string>> = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Values;
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      if (candidateId === null && keepReason === null) {
        const found = await findVaultDuplicates(normalizeEmail(parsed.data.email), normalizePhoneDigits(parsed.data.phone));
        if (found.length > 0) {
          setDuplicates(found);
          return;
        }
      }
      const id = await saveVaultCandidate(candidateId, toInput(parsed.data, showComp), keepReason);
      setDuplicates([]);
      onSaved(id);
    } catch (e) {
      setFormError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      noValidate
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        void save(null);
      }}
    >
      <section className={`${sectionCls} grid gap-4 sm:grid-cols-2`} aria-labelledby="sec-identity">
        <h2 id="sec-identity" className="sm:col-span-2 text-sm font-semibold">Identity and contact</h2>
        <TextField id="v-name" label="Full name" value={values.full_name} onChange={set("full_name")} error={errors.full_name} maxLength={120} required />
        <TextField id="v-email" label="Email" type="email" value={values.email} onChange={set("email")} error={errors.email} maxLength={254} />
        <TextField id="v-phone" label="Phone" value={values.phone} onChange={set("phone")} error={errors.phone} maxLength={30} hint="Used for duplicate checks. Digits are kept, other characters are ignored." />
        <TextField id="v-city" label="Current city" value={values.current_city} onChange={set("current_city")} error={errors.current_city} maxLength={120} />
        <TextField id="v-locs" label="Preferred locations" value={values.preferred_locations} onChange={set("preferred_locations")} error={errors.preferred_locations} maxLength={600} hint="Comma separated" />
      </section>

      <section className={`${sectionCls} grid gap-4 sm:grid-cols-2`} aria-labelledby="sec-career">
        <h2 id="sec-career" className="sm:col-span-2 text-sm font-semibold">Career</h2>
        <TextField id="v-title" label="Current title" value={values.current_title} onChange={set("current_title")} error={errors.current_title} maxLength={120} />
        <TextField id="v-company" label="Current company" value={values.current_company} onChange={set("current_company")} error={errors.current_company} maxLength={120} />
        <TextField id="v-exp" label="Total experience (years)" type="number" min={0} max={60} step="any" value={values.total_experience_years} onChange={set("total_experience_years")} error={errors.total_experience_years} />
        <TextField id="v-rexp" label="Relevant experience (years)" type="number" min={0} max={60} step="any" value={values.relevant_experience_years} onChange={set("relevant_experience_years")} error={errors.relevant_experience_years} />
        <TextField id="v-skills" label="Skills" value={values.skills} onChange={set("skills")} error={errors.skills} maxLength={600} hint="Comma separated. Saved in lower case without duplicates." />
        <TextField id="v-certs" label="Certifications" value={values.certifications} onChange={set("certifications")} error={errors.certifications} maxLength={600} />
        <TextAreaField id="v-edu" label="Education" rows={2} value={values.education} onChange={set("education")} error={errors.education} maxLength={500} />
      </section>

      <section className={`${sectionCls} grid gap-4 sm:grid-cols-2`} aria-labelledby="sec-avail">
        <h2 id="sec-avail" className="sm:col-span-2 text-sm font-semibold">Availability and links</h2>
        <SelectField id="v-avail" label="Availability" value={values.availability} onChange={set("availability")} error={errors.availability}>
          {Object.entries(AVAILABILITY_LABEL).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </SelectField>
        <TextField id="v-notice" label="Notice period (days)" type="number" min={0} max={365} value={values.notice_period_days} onChange={set("notice_period_days")} error={errors.notice_period_days} />
        <TextField id="v-li" label="LinkedIn" value={values.linkedin_url} onChange={set("linkedin_url")} error={errors.linkedin_url} placeholder="https://" />
        <TextField id="v-gh" label="GitHub" value={values.github_url} onChange={set("github_url")} error={errors.github_url} placeholder="https://" />
        <TextField id="v-pf" label="Portfolio" value={values.portfolio_url} onChange={set("portfolio_url")} error={errors.portfolio_url} placeholder="https://" />
        <TextField id="v-source" label="Source" value={values.source} onChange={set("source")} error={errors.source} maxLength={80} hint="For example: referral, job board, event, inbound" />
        <TextField id="v-tags" label="Tags" value={values.tags} onChange={set("tags")} error={errors.tags} maxLength={300} hint="Comma separated, for example: priority, backend" />
      </section>

      {showComp ? (
        <section className={`${sectionCls} grid gap-4 sm:grid-cols-2`} aria-labelledby="sec-comp">
          <h2 id="sec-comp" className="sm:col-span-2 text-sm font-semibold">Compensation (restricted)</h2>
          <p className="sm:col-span-2 text-xs text-muted">Visible only to the company owner and the assigned recruiter. Search results never include it.</p>
          <TextField id="v-cur" label="Current CTC (LPA)" type="number" min={0} max={1000} step="any" value={values.current_ctc_lpa} onChange={set("current_ctc_lpa")} error={errors.current_ctc_lpa} />
          <TextField id="v-exp-ctc" label="Expected CTC (LPA)" type="number" min={0} max={1000} step="any" value={values.expected_ctc_lpa} onChange={set("expected_ctc_lpa")} error={errors.expected_ctc_lpa} />
        </section>
      ) : (
        <p className={`${sectionCls} text-sm text-muted`}>Compensation is restricted to the company owner and the assigned recruiter, so it is not shown here.</p>
      )}

      <section className={`${sectionCls} space-y-4`} aria-labelledby="sec-notes">
        <h2 id="sec-notes" className="text-sm font-semibold">Internal notes</h2>
        <TextAreaField id="v-notes" label="Notes for the recruiting team" rows={3} value={values.internal_notes} onChange={set("internal_notes")} error={errors.internal_notes} maxLength={4000} hint="Visible to company members only. Not part of any public page." />
      </section>

      {duplicates.length > 0 && (
        <section role="alert" className="rounded-2xl border border-warn/40 bg-warn/5 p-4 space-y-3" aria-labelledby="dup-head">
          <h2 id="dup-head" className="text-sm font-semibold">Possible duplicates</h2>
          <p className="text-sm">These records share the same email or phone. Open one to review it, or keep this record separate and say why.</p>
          <ul className="space-y-1 text-sm">
            {duplicates.map((d) => (
              <li key={d.candidate_id}>
                <a className="underline" href={`/portal/hr/vault/${d.candidate_id}`}>{d.full_name}</a>
                {d.current_title ? ` · ${d.current_title}` : ""} · matched on {d.matched_on} · {d.status}
              </li>
            ))}
          </ul>
          <TextAreaField id="v-reason" label="Why keep this record separate?" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={1000} hint="At least 10 characters. Recorded in the candidate's timeline." />
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" disabled={busy || reason.trim().length < 10} onClick={() => void save(reason.trim())}>Keep separate and save</Btn>
            <Btn variant="ghost" onClick={() => setDuplicates([])}>Go back and edit</Btn>
          </div>
        </section>
      )}

      <ErrorAlert message={formError} />
      <div className="flex flex-wrap gap-2">
        <Btn type="submit" variant="primary" disabled={busy || duplicates.length > 0}>{busy ? "Saving…" : "Save candidate"}</Btn>
        {onCancel && <Btn type="button" variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Btn>}
      </div>
    </form>
  );
}

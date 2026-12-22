"use client";
import { useId, useState, type FormEvent } from "react";
import { Btn, Card } from "@/components/ui";
import { applyToOpening, type OpeningWithCompany } from "@/lib/hiring/api";
import { formatLPA, normalizeSkills, skillMatchPct, STAGE_LABEL } from "@/lib/hiring/domain";
import { applicationSchema } from "@/lib/hiring/schemas";
import type { Stage } from "@/lib/hiring/types";
import { EMPLOYMENT_LABEL, formatExperience, WORK_MODE_LABEL } from "./labels";
import { TextAreaField } from "./FormControls";

/** Match text. An empty candidate skill list is "add skills"; an opening without skills has nothing to match. */
export function matchLabel(mySkills: string[], openingSkills: string[]): string {
  if (normalizeSkills(mySkills).length === 0) return "Add skills to see match";
  const pct = skillMatchPct(mySkills, openingSkills);
  return pct === null ? "No skills listed for this role" : `${pct}% skill match`;
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11px] uppercase tracking-wide text-muted">{label}</dt>
      <dd className="text-sm">{value}</dd>
    </div>
  );
}

interface Props {
  opening: OpeningWithCompany;
  mySkills: string[];
  appliedStage: Stage | null;
  onApplied: () => void;
}

export function OpeningCard({ opening, mySkills, appliedStage, onApplied }: Props) {
  const formId = useId();
  const [showForm, setShowForm] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const have = new Set(normalizeSkills(mySkills));
  const companyName = opening.company?.name ?? "Company";

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = applicationSchema.safeParse({ note });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your note");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await applyToOpening(opening.id, parsed.data.note);
      setShowForm(false);
      setNote("");
      onApplied();
    } catch (err) {
      const msg = (err as Error).message;
      if (/already submitted/i.test(msg)) {
        setShowForm(false);
        setNotice("You have already applied to this role.");
        onApplied();
      } else {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-base font-semibold">{opening.title}</h3>
          <p className="text-sm text-muted">
            {companyName}
            {opening.location ? ` · ${opening.location}` : ""}
          </p>
        </div>
        {appliedStage ? (
          <span className="rounded-full bg-good/15 px-2.5 py-1 text-xs font-semibold text-good">Applied · {STAGE_LABEL[appliedStage]}</span>
        ) : (
          <Btn variant="primary" aria-expanded={showForm} aria-controls={formId} onClick={() => { setShowForm((v) => !v); setError(""); }}>
            {showForm ? "Close" : "Apply"}
          </Btn>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
        <Meta label="Work mode" value={WORK_MODE_LABEL[opening.work_mode]} />
        <Meta label="Type" value={EMPLOYMENT_LABEL[opening.employment_type]} />
        <Meta label="Experience" value={formatExperience(opening.min_years, opening.max_years)} />
        <Meta label="Salary" value={formatLPA(opening.salary_min_lpa, opening.salary_max_lpa)} />
      </dl>

      <p className="text-xs text-muted">{matchLabel(mySkills, opening.skills)}</p>
      {opening.skills.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Skills">
          {opening.skills.map((s) => (
            <li
              key={s}
              className={`rounded-md border px-1.5 py-0.5 text-[11px] ${have.has(s.toLowerCase()) ? "border-good/50 text-good" : "border-line text-muted"}`}
            >
              {s}
            </li>
          ))}
        </ul>
      )}

      {opening.description && <p className="line-clamp-3 whitespace-pre-line text-sm text-muted">{opening.description}</p>}

      {notice && <p role="status" className="text-sm text-warn">{notice}</p>}

      {showForm && !appliedStage && (
        <form id={formId} onSubmit={submit} noValidate className="space-y-3 border-t border-line pt-3">
          <TextAreaField
            label="Note to the recruiter (optional)"
            hint="Say why this role fits you. Up to 1000 characters."
            value={note}
            maxLength={1000}
            rows={3}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
            error={error || undefined}
          />
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" type="submit" disabled={busy}>
              {busy ? "Submitting…" : "Submit application"}
            </Btn>
            <Btn type="button" variant="ghost" disabled={busy} onClick={() => setShowForm(false)}>
              Cancel
            </Btn>
          </div>
        </form>
      )}
    </Card>
  );
}

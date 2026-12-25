"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { ErrorAlert, SelectField, TextAreaField, TextField, errorMessage, sectionCls, zodErrors } from "@/components/portal/hr/shared";
import { milestonesMatchPrice, CURRENCIES } from "@/lib/marketplace/domain";
import type { ProposalRow } from "@/lib/marketplace/api";
import { saveProposalFull } from "@/lib/marketplace/api-projects";
import { proposalSchema } from "@/lib/marketplace/schemas";

interface MilestoneDraft { title: string; description: string; amount: string; due_date: string }

interface Values {
  price: string;
  currency: string;
  timeline_weeks: string;
  proposed_start: string;
  understanding: string;
  solution: string;
  technical_approach: string;
  scope: string;
  deliverables: string;
  team: string;
  relevant_experience: string;
  portfolio: string;
  payment_schedule: string;
  assumptions: string;
  exclusions: string;
  valid_until: string;
}

const linesToTeam = (text: string) =>
  text.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const [role, count] = l.split(",").map((s) => s.trim());
    return { role: role ?? "", count: Math.max(1, Number.parseInt(count ?? "1", 10) || 1) };
  }).filter((t) => t.role);

const linesToList = (text: string) => text.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 20);

export function ProposalEditor({
  projectId, projectCurrency, existing, canEdit, reason, onSaved,
}: {
  projectId: string;
  projectCurrency: string;
  existing: ProposalRow | null;
  canEdit: boolean;
  reason?: string;
  onSaved: (id: string, submitted: boolean) => void;
}) {
  const [values, setValues] = useState<Values>(() => ({
    price: existing?.price != null ? String(existing.price) : "",
    currency: existing?.currency ?? projectCurrency,
    timeline_weeks: existing?.timeline_weeks != null ? String(existing.timeline_weeks) : "",
    proposed_start: existing?.proposed_start ?? "",
    understanding: existing?.understanding ?? "",
    solution: existing?.solution ?? "",
    technical_approach: existing?.technical_approach ?? "",
    scope: existing?.scope ?? "",
    deliverables: existing?.deliverables ?? "",
    team: (existing?.team_composition ?? []).map((t) => `${t.role}, ${t.count}`).join("\n"),
    relevant_experience: existing?.relevant_experience ?? "",
    portfolio: (existing?.portfolio_refs ?? []).join("\n"),
    payment_schedule: existing?.payment_schedule ?? "",
    assumptions: existing?.assumptions ?? "",
    exclusions: existing?.exclusions ?? "",
    valid_until: existing?.valid_until ?? "",
  }));
  const [milestones, setMilestones] = useState<MilestoneDraft[]>(() =>
    (existing?.milestones ?? []).map((m) => ({ title: m.title, description: m.description ?? "", amount: String(m.amount), due_date: m.due_date ?? "" })),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof Values>(k: K, v: Values[K]) => {
    setValues((prev) => ({ ...prev, [k]: v }));
    setErrors((e) => {
      const n = { ...e };
      delete n[k];
      return n;
    });
  };

  const save = async (submit: boolean) => {
    setError(null);
    const nul = (s: string) => (s.trim() === "" ? null : s);
    const priceNum = nul(values.price) == null ? null : Number(values.price);
    const parsed = proposalSchema.safeParse({
      price: nul(values.price),
      currency: values.currency,
      timeline_weeks: nul(values.timeline_weeks),
      proposed_start: nul(values.proposed_start) ?? "",
      understanding: values.understanding,
      solution: values.solution,
      technical_approach: values.technical_approach,
      scope: values.scope,
      deliverables: values.deliverables,
      relevant_experience: values.relevant_experience,
      payment_schedule: values.payment_schedule,
      assumptions: values.assumptions,
      exclusions: values.exclusions,
      valid_until: nul(values.valid_until) ?? "",
      milestones: milestones.map((m) => ({ title: m.title, description: m.description, amount: m.amount === "" ? 0 : Number(m.amount), due_date: nul(m.due_date) ?? "" })),
    });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      setError("Check the highlighted fields.");
      return;
    }
    if (priceNum != null && !milestonesMatchPrice(priceNum, parsed.data.milestones)) {
      setError("Milestone amounts must add up to the quotation.");
      return;
    }
    if (submit && (priceNum == null || !values.timeline_weeks || !values.understanding.trim())) {
      setError("Before submitting, enter the quotation, timeline and your understanding of the project.");
      return;
    }
    setBusy(true);
    try {
      const id = await saveProposalFull(projectId, {
        ...parsed.data,
        team_composition: linesToTeam(values.team),
        portfolio_refs: linesToList(values.portfolio),
      }, submit);
      onSaved(id, submit);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };


  return (
    <section className={sectionCls} aria-labelledby="proposal-editor">
      <h2 id="proposal-editor" className="mb-1 text-sm font-semibold">Your proposal</h2>
      {reason && <p className="mb-3 text-xs text-muted">{reason}</p>}
      <fieldset disabled={!canEdit || busy} className="grid gap-4 sm:grid-cols-2">
        <legend className="sr-only">Quotation and timeline</legend>
        <TextField id="pe-price" label={`Quotation (${values.currency})`} type="number" min={0} step="any" value={values.price} onChange={(e) => set("price", e.target.value)} error={errors.price} />
        <SelectField id="pe-currency" label="Currency" value={values.currency} onChange={(e) => set("currency", e.target.value)} error={errors.currency} hint="Must match the project currency">
          {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </SelectField>
        <TextField id="pe-weeks" label="Estimated timeline (weeks)" type="number" min={1} max={260} value={values.timeline_weeks} onChange={(e) => set("timeline_weeks", e.target.value)} error={errors.timeline_weeks} />
        <TextField id="pe-start" label="Proposed start date" type="date" value={values.proposed_start} onChange={(e) => set("proposed_start", e.target.value)} error={errors.proposed_start} />
        <TextField id="pe-valid" label="Proposal valid until" type="date" value={values.valid_until} onChange={(e) => set("valid_until", e.target.value)} error={errors.valid_until} />
        <div className="sm:col-span-2 grid gap-4">
          <TextAreaField id="pe-under" label="Your understanding of the project" rows={3} maxLength={3000} value={values.understanding} onChange={(e) => set("understanding", e.target.value)} error={errors.understanding} />
          <TextAreaField id="pe-solution" label="Proposed solution" rows={4} maxLength={5000} value={values.solution} onChange={(e) => set("solution", e.target.value)} error={errors.solution} />
          <TextAreaField id="pe-tech" label="Technical approach" rows={4} maxLength={5000} value={values.technical_approach} onChange={(e) => set("technical_approach", e.target.value)} error={errors.technical_approach} />
          <TextAreaField id="pe-scope" label="Scope of work" rows={3} maxLength={5000} value={values.scope} onChange={(e) => set("scope", e.target.value)} error={errors.scope} />
          <TextAreaField id="pe-deliv" label="Deliverables" rows={3} maxLength={3000} value={values.deliverables} onChange={(e) => set("deliverables", e.target.value)} error={errors.deliverables} />
          <TextAreaField id="pe-team" label="Team composition (one per line: role, count)" rows={3} value={values.team} onChange={(e) => set("team", e.target.value)} error={errors.team_composition} hint="Example: Backend engineer, 2" />
          <TextAreaField id="pe-exp" label="Relevant experience" rows={3} maxLength={3000} value={values.relevant_experience} onChange={(e) => set("relevant_experience", e.target.value)} error={errors.relevant_experience} />
          <TextAreaField id="pe-port" label="Portfolio references (one link per line)" rows={2} value={values.portfolio} onChange={(e) => set("portfolio", e.target.value)} error={errors.portfolio_refs} />
          <TextAreaField id="pe-pay" label="Payment schedule" rows={2} maxLength={2000} value={values.payment_schedule} onChange={(e) => set("payment_schedule", e.target.value)} error={errors.payment_schedule} />
          <TextAreaField id="pe-assume" label="Assumptions" rows={2} maxLength={3000} value={values.assumptions} onChange={(e) => set("assumptions", e.target.value)} error={errors.assumptions} />
          <TextAreaField id="pe-excl" label="Exclusions" rows={2} maxLength={3000} value={values.exclusions} onChange={(e) => set("exclusions", e.target.value)} error={errors.exclusions} />
        </div>
      </fieldset>

      <div className="mt-6 space-y-3">
        <h3 className="text-sm font-semibold">Milestones (optional)</h3>
        <p className="text-xs text-muted">If you add milestones, their amounts must add up to the quotation.</p>
        {milestones.map((m, i) => (
          <div key={i} className="grid gap-2 rounded-lg border border-line p-3 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
            <TextField id={`ms-t-${i}`} label={`Milestone ${i + 1} name`} maxLength={200} value={m.title} disabled={!canEdit} onChange={(e) => setMilestones((list) => list.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
            <TextField id={`ms-a-${i}`} label="Amount" type="number" min={0} step="any" value={m.amount} disabled={!canEdit} onChange={(e) => setMilestones((list) => list.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
            <TextField id={`ms-d-${i}`} label="Due date" type="date" value={m.due_date} disabled={!canEdit} onChange={(e) => setMilestones((list) => list.map((x, j) => (j === i ? { ...x, due_date: e.target.value } : x)))} />
            <Btn variant="ghost" disabled={!canEdit} onClick={() => setMilestones((list) => list.filter((_, j) => j !== i))}>Remove</Btn>
          </div>
        ))}
        <Btn disabled={!canEdit || milestones.length >= 20} onClick={() => setMilestones((list) => [...list, { title: "", description: "", amount: "", due_date: "" }])}>Add milestone</Btn>
      </div>

      <div className="mt-6 space-y-3">
        <ErrorAlert message={error} />
        <div className="flex flex-wrap gap-2">
          <Btn disabled={!canEdit || busy} onClick={() => save(false)}>{busy ? "Saving…" : existing && existing.status !== "draft" ? "Save revision" : "Save draft"}</Btn>
          {(!existing || existing.status === "draft") && (
            <Btn variant="primary" disabled={!canEdit || busy} onClick={() => save(true)}>{busy ? "Submitting…" : "Submit proposal"}</Btn>
          )}
          {existing && (existing.status === "submitted" || existing.status === "shortlisted") && (
            <Btn variant="primary" disabled={!canEdit || busy} onClick={() => save(true)}>Submit revision</Btn>
          )}
        </div>
      </div>
    </section>
  );
}

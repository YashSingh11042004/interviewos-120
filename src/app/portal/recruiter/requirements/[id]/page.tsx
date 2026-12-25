"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, SelectField, TextAreaField, errorMessage, fmtDate, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card, H } from "@/components/ui";
import { formatINR } from "@/lib/hiring/domain";
import { getFreelanceProfile, getRequirement, listMySubmissions, listRecruiterCandidates, submitCandidate } from "@/lib/marketplace/api";
import { canSubmitCandidate } from "@/lib/marketplace/domain";
import { usePortalSession } from "@/lib/hiring/session";
import { bonusSummary } from "@/lib/marketplace/format";

export default function RecruiterRequirementDetailPage() {
  return (
    <RoleGate allow={["freelance"]}>
      <Detail />
    </RoleGate>
  );
}

function Detail() {
  const { id } = useParams<{ id: string }>();
  const s = usePortalSession();
  const req = useAsync(async () => getRequirement(id), [id]);
  const profile = useAsync(async () => (s.userId ? getFreelanceProfile(s.userId) : null), [s.userId]);
  const candidates = useAsync(async () => (s.userId ? listRecruiterCandidates(s.userId) : []), [s.userId]);
  const mine = useAsync(async () => (s.userId ? listMySubmissions(s.userId) : []), [s.userId]);
  const [candidateId, setCandidateId] = useState("");
  const [note, setNote] = useState("");
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [submitErrors, setSubmitErrors] = useState<Record<string, string>>({});

  const r = req.data;
  const alreadyMine = useMemo(() => new Set((mine.data ?? []).filter((m) => r && m.requirement_id === r.id).map((m) => m.recruiter_candidate_id)), [mine.data, r]);

  if (req.loading) return <p className="text-sm text-muted">Loading requirement…</p>;
  if (req.error) return <ErrorAlert message={req.error} />;
  if (!r) {
    return (
      <Card className="space-y-2">
        <H>Requirement not found</H>
        <Link href="/portal/recruiter/requirements" className="text-sm underline">Back to requirements</Link>
      </Card>
    );
  }

  const verified = profile.data?.verification === "verified";
  const deadlinePassed = !!r.deadline && new Date(r.deadline) <= new Date();
  const blocker =
    r.status !== "published" ? "This requirement is not open for submissions."
    : deadlinePassed ? "The submission deadline has passed."
    : r.companies?.verification !== "verified" ? "The company is not verified yet."
    : !verified ? "Your recruiter account must be verified before you can submit candidates."
    : null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const errs: Record<string, string> = {};
    if (!candidateId) errs.candidate = "Choose a candidate";
    if (!accepted) errs.accepted = "You must accept the bonus terms to submit";
    setSubmitErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setBusy(true);
    try {
      await submitCandidate(r.id, candidateId, note.trim());
      setSuccess("Candidate submitted. Track progress in your pipeline.");
      setCandidateId("");
      setNote("");
      setAccepted(false);
      mine.reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link href="/portal/recruiter/requirements" className="text-xs text-muted hover:text-fg">← All requirements</Link>
        <h1 className="text-xl font-semibold">{r.title}</h1>
        <p className="text-sm text-muted">{r.companies?.name ?? "Company"} · {r.work_mode} · {r.employment_type.replace("_", " ")} · {r.vacancies} vacancy(ies) · Deadline {fmtDate(r.deadline)}</p>
        <div className="mt-2 flex flex-wrap gap-2"><Badge tone={r.status === "published" ? "good" : "muted"}>{r.status}</Badge>{r.companies?.verification && <Badge tone={r.companies.verification === "verified" ? "good" : "warn"}>Company {r.companies.verification}</Badge>}</div>
      </div>

      <section className={`${sectionCls} space-y-4`} aria-labelledby="terms-heading">
        <h2 id="terms-heading" className="text-sm font-semibold">Bonus terms</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-muted">Bonus</dt><dd>{bonusSummary(r)}</dd></div>
          <div><dt className="text-xs text-muted">Retention before eligible</dt><dd>{r.bonus_retention_days > 0 ? `${r.bonus_retention_days} days after joining` : "Eligible on joining"}</dd></div>
          <div className="sm:col-span-2"><dt className="text-xs text-muted">Eligibility</dt><dd className="whitespace-pre-line">{r.bonus_eligibility || "Not specified"}</dd></div>
          <div className="sm:col-span-2"><dt className="text-xs text-muted">Payment terms</dt><dd className="whitespace-pre-line">{r.payment_terms || "Not specified"}</dd></div>
        </dl>
        <p className="text-xs text-muted">The bonus is not payable when a candidate is submitted or interviewed. It becomes eligible only after the candidate joins{r.bonus_retention_days > 0 ? " and the retention period ends" : ""}. The company records payment outside this app.</p>
      </section>

      <section className={`${sectionCls} space-y-3`} aria-labelledby="desc-heading">
        <h2 id="desc-heading" className="text-sm font-semibold">Role</h2>
        <p className="whitespace-pre-line text-sm">{r.description || "No description provided."}</p>
        {r.interview_process && <><h3 className="pt-2 text-sm font-semibold">Interview process</h3><p className="whitespace-pre-line text-sm">{r.interview_process}</p></>}
        <p className="text-sm text-muted">Experience: {r.min_years ?? 0}–{r.max_years ?? "any"} years · Salary: {r.salary_min_lpa ?? "—"}–{r.salary_max_lpa ?? "—"} LPA · Skills: {r.required_skills.join(", ") || "not listed"}</p>
        {r.location && <p className="text-sm text-muted">Location: {r.location}</p>}
        {r.bonus_type === "fixed" && <p className="text-xs text-muted">Fixed bonus: {formatINR(r.bonus_fixed_inr ?? 0)}</p>}
      </section>

      <section className={`${sectionCls} space-y-4`} aria-labelledby="submit-heading">
        <h2 id="submit-heading" className="text-sm font-semibold">Submit a candidate</h2>
        {blocker ? (
          <p role="status" className="text-sm text-warn">{blocker}</p>
        ) : (candidates.data ?? []).length === 0 ? (
          <EmptyState>Add a candidate to your pool and get their consent first. <Link href="/portal/recruiter/talent" className="underline">Go to candidates</Link></EmptyState>
        ) : (
          <form onSubmit={submit} noValidate className="space-y-4" aria-label="Submit candidate">
            <SelectField id="sub-candidate" label="Candidate" value={candidateId} onChange={(e) => setCandidateId(e.target.value)} error={submitErrors.candidate} disabled={busy}>
              <option value="">Choose a candidate</option>
              {(candidates.data ?? []).map((c) => {
                const reason = alreadyMine.has(c.id) ? "already submitted here" : canSubmitCandidate(c.consent_status, c.email);
                return (
                  <option key={c.id} value={c.id} disabled={!!reason}>
                    {c.full_name}{reason ? ` (${reason})` : ""}
                  </option>
                );
              })}
            </SelectField>
            <TextAreaField id="sub-note" label="Note for the company (optional)" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} disabled={busy} hint="The company sees this note." />
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-accent" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} disabled={busy} aria-describedby={submitErrors.accepted ? "accept-error" : undefined} />
              <span>I accept the bonus terms shown above for this requirement.</span>
            </label>
            {submitErrors.accepted && <p id="accept-error" className="text-xs text-bad">{submitErrors.accepted}</p>}
            <ErrorAlert message={error} />
            {success && <p role="status" className="text-sm text-good">{success}</p>}
            <Btn type="submit" variant="primary" disabled={busy}>{busy ? "Submitting…" : "Submit candidate"}</Btn>
          </form>
        )}
      </section>
    </div>
  );
}

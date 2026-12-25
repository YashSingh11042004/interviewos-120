"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { RequirementForm, requirementToValues } from "@/components/marketplace/RequirementForm";
import { Badge, EmptyState, ErrorAlert, SelectField, TextAreaField, TextField, errorMessage, fmtDate, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card, H } from "@/components/ui";
import { formatINR } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import { getCompanyCandidateWithResume, type CompanyCandidateWithResume } from "@/lib/marketplace/api-recruiter";
import {
  confirmBonus, getRequirement, listMyBonuses, listRequirementSubmissions, moveSubmission, rateRecruiter, raiseBonusDispute,
  saveRequirement, setRequirementStatus, signedFileUrl, type BonusRow, type Requirement, type SubmissionRow,
} from "@/lib/marketplace/api";
import { BONUS_LABEL, STAGE_LABEL, companyNextStages, type BonusStatus, type RecruiterStage } from "@/lib/marketplace/domain";
import type { RequirementInput } from "@/lib/marketplace/schemas";
import { bonusSummary } from "@/lib/marketplace/format";

export default function CompanyRequirementDetailPage() {
  return (
    <RoleGate allow={["hr"]}>
      <Detail />
    </RoleGate>
  );
}

const STATUS_ACTIONS: Record<string, { to: "published" | "paused" | "closed" | "filled"; label: string; confirm?: string }[]> = {
  draft: [{ to: "published", label: "Publish to verified recruiters" }],
  published: [
    { to: "paused", label: "Pause" },
    { to: "filled", label: "Mark filled", confirm: "Mark this requirement as filled? Recruiters will no longer be able to submit candidates." },
    { to: "closed", label: "Close", confirm: "Close this requirement? Open submissions stay in the pipeline but no new candidates can be submitted." },
  ],
  paused: [
    { to: "published", label: "Resume (publish)" },
    { to: "closed", label: "Close", confirm: "Close this requirement? No new candidates can be submitted." },
  ],
};

function Detail() {
  const { id } = useParams<{ id: string }>();
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const isOwner = s.membership?.role === "owner";
  const req = useAsync(async () => getRequirement(id), [id]);
  const subs = useAsync(async () => listRequirementSubmissions(id), [id]);
  const bonuses = useAsync(async () => listMyBonuses(), [id]);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (req.loading) return <p className="text-sm text-muted">Loading requirement…</p>;
  if (req.error) return <ErrorAlert message={req.error} />;
  const r = req.data;
  if (!r || r.company_id !== companyId) {
    return (
      <Card className="space-y-2">
        <H>Requirement not found</H>
        <Link href="/portal/hr/requirements" className="text-sm underline">Back to requirements</Link>
      </Card>
    );
  }

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await fn();
      setNotice(ok);
      req.reload();
      subs.reload();
      bonuses.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = (to: "published" | "paused" | "closed" | "filled", confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    void run(() => setRequirementStatus(r.id, to), `Requirement is now ${to}.`);
  };

  const save = async (data: RequirementInput) => {
    if (!companyId || !s.userId) return;
    await saveRequirement(companyId, s.userId, data, r.id);
    setEditing(false);
    setNotice("Requirement updated.");
    req.reload();
  };

  const hasSubmissions = (subs.data ?? []).length > 0;
  const actions = STATUS_ACTIONS[r.status] ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/portal/hr/requirements" className="text-xs text-muted hover:text-fg">← All requirements</Link>
          <h1 className="text-xl font-semibold">{r.title}</h1>
          <p className="text-sm text-muted">{r.vacancies} vacancy(ies) · {r.urgency} urgency · Deadline {fmtDate(r.deadline)} · {bonusSummary(r)}</p>
        </div>
        <Badge tone={r.status === "published" ? "good" : "muted"}>{r.status}</Badge>
      </div>

      <ErrorAlert message={error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}

      {actions.length > 0 && (
        <section className={`${sectionCls} space-y-3`} aria-labelledby="status-heading">
          <h2 id="status-heading" className="text-sm font-semibold">Status</h2>
          {r.status === "draft" && <p className="text-xs text-muted">Publishing sends the requirement to verified freelance recruiters. The company must be verified.</p>}
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => (
              <Btn key={a.to} variant={a.to === "published" ? "primary" : "default"} disabled={busy} onClick={() => changeStatus(a.to, a.confirm)}>{a.label}</Btn>
            ))}
          </div>
        </section>
      )}

      <section className={`${sectionCls} space-y-3`} aria-labelledby="edit-heading">
        <div className="flex items-center justify-between gap-3">
          <h2 id="edit-heading" className="text-sm font-semibold">Requirement details</h2>
          <Btn onClick={() => setEditing((v) => !v)} aria-expanded={editing}>{editing ? "Cancel edit" : "Edit"}</Btn>
        </div>
        {!editing ? (
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="sm:col-span-2"><dt className="text-xs text-muted">Description</dt><dd className="whitespace-pre-line">{r.description || "—"}</dd></div>
            <div><dt className="text-xs text-muted">Skills</dt><dd>{r.required_skills.join(", ") || "—"}</dd></div>
            <div><dt className="text-xs text-muted">Location / mode</dt><dd>{r.location || "—"} · {r.work_mode}</dd></div>
            <div><dt className="text-xs text-muted">Interview process</dt><dd className="whitespace-pre-line">{r.interview_process || "—"}</dd></div>
            <div><dt className="text-xs text-muted">Payment terms</dt><dd className="whitespace-pre-line">{r.payment_terms || "—"}</dd></div>
            <div className="sm:col-span-2"><dt className="text-xs text-muted">Bonus eligibility</dt><dd className="whitespace-pre-line">{r.bonus_eligibility || "—"}</dd></div>
          </dl>
        ) : (
          <>
            {hasSubmissions && <p className="text-xs text-warn">Bonus terms are locked because candidates have already been submitted. You can still change the other fields.</p>}
            <RequirementForm initial={requirementToValues(r as Requirement)} bonusLocked={hasSubmissions} submitLabel="Save changes" onSubmit={save} />
          </>
        )}
      </section>

      <section className="space-y-3" aria-labelledby="subs-heading">
        <h2 id="subs-heading" className="text-sm font-semibold">Submitted candidates</h2>
        <p className="text-xs text-muted">The app records payments. It does not transfer money. Enter the payment reference after you pay the recruiter outside the app.</p>
        <ErrorAlert message={subs.error} />
        {subs.loading ? <p className="text-sm text-muted">Loading candidates…</p> : (subs.data ?? []).length === 0 ? (
          <EmptyState>No candidates submitted yet.</EmptyState>
        ) : (
          (subs.data ?? []).map((row) => (
            <SubmissionCard
              key={row.id}
              row={row}
              isOwner={isOwner}
              bonus={(bonuses.data ?? []).find((b) => b.recruiter_submission_id === row.id) ?? null}
              onChanged={() => { subs.reload(); bonuses.reload(); }}
            />
          ))
        )}
      </section>
    </div>
  );
}

function SubmissionCard({ row, isOwner, bonus, onChanged }: {
  row: SubmissionRow; isOwner: boolean; bonus: BonusRow | null; onChanged: () => void;
}) {
  const stage = row.stage as RecruiterStage;
  const [candidate, setCandidate] = useState<CompanyCandidateWithResume | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [nextStage, setNextStage] = useState<RecruiterStage | "">("");
  const [ctc, setCtc] = useState("");
  const [note, setNote] = useState("");
  const [rating, setRating] = useState("5");
  const [ratingComment, setRatingComment] = useState("");
  const [payRef, setPayRef] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const next = companyNextStages(stage);

  const loadCandidate = async () => {
    if (candidate !== undefined) return;
    try {
      setCandidate(await getCompanyCandidateWithResume(row.recruiter_candidate_id));
    } catch (e) {
      setError(errorMessage(e));
      setCandidate(null);
    }
  };

  const toggle = () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) void loadCandidate();
  };

  const wrap = async (fn: () => Promise<void>, ok: string) => {
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      await fn();
      setMessage(ok);
      onChanged();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const move = () => {
    if (!nextStage) return setError("Choose the next stage");
    if (nextStage === "rejected" && !window.confirm("Reject this candidate? Any pending bonus for them is voided.")) return;
    const ctcValue = ctc.trim() === "" ? null : Number(ctc);
    if (nextStage === "offer_accepted" && (ctcValue == null || !(ctcValue > 0))) return setError("Enter the agreed annual CTC in LPA for the offer");
    void wrap(() => moveSubmission(row.id, nextStage, note.trim(), nextStage === "offer_accepted" ? ctcValue : null), `Moved to ${STAGE_LABEL[nextStage]}.`);
    setNextStage("");
    setCtc("");
    setNote("");
  };

  const openResume = async () => {
    if (!candidate?.resume_path) return;
    try {
      window.open(await signedFileUrl(candidate.resume_path), "_blank", "noopener");
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const rate = () => {
    const value = Number(rating);
    void wrap(() => rateRecruiter(row.id, value, ratingComment.trim()), "Recruiter rated. Thank you.");
  };

  const payBonus = () => {
    if (!bonus) return;
    if (!payRef.trim()) return setError("Enter the payment reference you used outside the app");
    if (!window.confirm(`Record a payment of ${formatINR(Number(bonus.amount_inr))} with reference ${payRef.trim()}? This records the payment only.`)) return;
    void wrap(() => confirmBonus(bonus.id, "pay", payRef.trim()), "Payment recorded.");
    setPayRef("");
  };

  const dispute = () => {
    if (!bonus) return;
    if (disputeReason.trim().length < 10) return setError("Describe the problem in at least 10 characters");
    void wrap(() => raiseBonusDispute(bonus.id, disputeReason.trim()), "Dispute raised. An administrator will review it.");
    setDisputeReason("");
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="font-semibold">{row.recruiter_candidates?.full_name ?? candidate?.full_name ?? "Candidate"}</div>
          <div className="text-xs text-muted">Submitted {fmtDate(row.submitted_at)} · last change {fmtDate(row.stage_changed_at)}</div>
          {row.recruiter_note && <p className="mt-1 text-sm text-muted">Recruiter note: {row.recruiter_note}</p>}
        </div>
        <div className="flex items-center gap-2"><Badge tone={stage === "joined" ? "good" : stage === "rejected" || stage === "withdrawn" ? "bad" : "accent"}>{STAGE_LABEL[stage]}</Badge>
          <Btn variant="ghost" onClick={toggle} aria-expanded={open}>{open ? "Hide" : "Review"}</Btn></div>
      </div>

      {open && (
        <div className="space-y-4 border-t border-line pt-3">
          {candidate === undefined ? <p className="text-sm text-muted">Loading candidate…</p> : candidate === null ? (
            <p className="text-sm text-muted">This candidate&apos;s profile is not available to you. Consent may have been withdrawn.</p>
          ) : (
            <dl className="grid gap-2 text-sm sm:grid-cols-2">
              <div className="sm:col-span-2"><dt className="text-xs text-muted">Headline</dt><dd>{candidate.headline || "—"}</dd></div>
              <div className="sm:col-span-2"><dt className="text-xs text-muted">Summary</dt><dd className="whitespace-pre-line">{candidate.summary || "—"}</dd></div>
              <div><dt className="text-xs text-muted">Skills</dt><dd>{candidate.skills.join(", ") || "—"}</dd></div>
              <div><dt className="text-xs text-muted">Experience</dt><dd>{candidate.years_experience ?? "—"} years</dd></div>
              <div><dt className="text-xs text-muted">Expected CTC</dt><dd>{candidate.expected_ctc_lpa ?? "—"} LPA</dd></div>
              <div><dt className="text-xs text-muted">Notice / availability</dt><dd>{candidate.notice_period_days ?? "—"} days · {candidate.availability.replace("_", " ")}</dd></div>
              <div className="sm:col-span-2 flex items-center gap-3">
                {candidate.resume_path ? <Btn onClick={() => void openResume()}>Open resume</Btn> : <span className="text-muted">No resume shared.</span>}
              </div>
            </dl>
          )}

          {next.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2" aria-label="Move stage">
              <SelectField id={`move-${row.id}`} label="Move to" value={nextStage} onChange={(e) => setNextStage(e.target.value as RecruiterStage)} disabled={busy}>
                <option value="">Choose a stage</option>
                {next.map((st) => <option key={st} value={st}>{STAGE_LABEL[st]}</option>)}
              </SelectField>
              {nextStage === "offer_accepted" && (
                <TextField id={`ctc-${row.id}`} label="Agreed annual CTC (LPA)" type="number" min={0} step="any" value={ctc} onChange={(e) => setCtc(e.target.value)} hint="Used to compute a percentage bonus." disabled={busy} />
              )}
              <div className="sm:col-span-2"><TextAreaField id={`note-${row.id}`} label="Note (optional, shared with the recruiter)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} disabled={busy} /></div>
              <div className="sm:col-span-2"><Btn variant="primary" onClick={move} disabled={busy}>Move candidate</Btn></div>
            </div>
          )}

          {stage === "joined" && (
            <div className="grid gap-3 sm:grid-cols-3" aria-label="Rate recruiter">
              <SelectField id={`rate-${row.id}`} label="Rate this recruiter" value={rating} onChange={(e) => setRating(e.target.value)} disabled={busy}>
                {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n > 1 ? "s" : ""}</option>)}
              </SelectField>
              <div className="sm:col-span-2"><TextAreaField id={`rc-${row.id}`} label="Comment (optional)" rows={2} value={ratingComment} onChange={(e) => setRatingComment(e.target.value)} maxLength={1000} disabled={busy} /></div>
              <div className="sm:col-span-3"><Btn onClick={rate} disabled={busy}>Submit rating</Btn></div>
            </div>
          )}

          {bonus && (
            <div className="space-y-3 border-t border-line pt-3" aria-label="Recruiter bonus">
              <div className="text-sm">Bonus {formatINR(Number(bonus.amount_inr))} · <Badge tone={bonus.status === "paid" ? "good" : "warn"}>{BONUS_LABEL[bonus.status as BonusStatus]}</Badge>
                {bonus.status === "pending" && bonus.eligible_after && <span className="text-muted"> · eligible after {fmtDate(bonus.eligible_after)}</span>}
              </div>
              {isOwner && bonus.status === "eligible" && (
                <Btn variant="primary" disabled={busy} onClick={() => void wrap(() => confirmBonus(bonus.id, "approve", null), "Bonus approved for payment.")}>Approve bonus</Btn>
              )}
              {isOwner && bonus.status === "approved" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <TextField id={`ref-${bonus.id}`} label="Payment reference" value={payRef} onChange={(e) => setPayRef(e.target.value)} maxLength={120} disabled={busy} hint="The bank or UPI reference you used." />
                  <div className="flex items-end"><Btn variant="primary" disabled={busy} onClick={payBonus}>Record payment</Btn></div>
                </div>
              )}
              {!isOwner && <p className="text-xs text-muted">Only the company owner can approve or record payment.</p>}
              {(bonus.status === "pending" || bonus.status === "eligible" || bonus.status === "approved") && (
                <div className="space-y-2">
                  <TextAreaField id={`disp-${bonus.id}`} label="Raise a dispute on this bonus" rows={2} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} maxLength={2000} disabled={busy} hint="At least 10 characters. The bonus is frozen until an administrator resolves it." />
                  <Btn onClick={dispute} disabled={busy}>Raise dispute</Btn>
                </div>
              )}
            </div>
          )}
          <ErrorAlert message={error} />
          {message && <p role="status" className="text-sm text-good">{message}</p>}
        </div>
      )}
      {!open && <ErrorAlert message={error} />}
      {!open && message && <p role="status" className="text-sm text-good">{message}</p>}
    </Card>
  );
}

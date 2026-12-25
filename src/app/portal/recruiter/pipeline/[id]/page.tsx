"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, TextAreaField, errorMessage, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card, H } from "@/components/ui";
import { formatINR } from "@/lib/hiring/domain";
import { getMySubmission, listMyBonuses, listSubmissionEvents, moveSubmission } from "@/lib/marketplace/api";
import { BONUS_LABEL, STAGE_LABEL, canRecruiterWithdraw, type BonusStatus, type RecruiterStage } from "@/lib/marketplace/domain";

export default function SubmissionDetailPage() {
  return (
    <RoleGate allow={["freelance"]}>
      <SubmissionDetail />
    </RoleGate>
  );
}

function SubmissionDetail() {
  const { id } = useParams<{ id: string }>();
  const sub = useAsync(async () => getMySubmission(id), [id]);
  const events = useAsync(async () => listSubmissionEvents(id), [id]);
  const bonus = useAsync(async () => (await listMyBonuses()).find((b) => b.recruiter_submission_id === id) ?? null, [id]);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  if (sub.loading) return <p className="text-sm text-muted">Loading submission…</p>;
  if (sub.error) return <ErrorAlert message={sub.error} />;
  if (!sub.data) {
    return (
      <Card className="space-y-2">
        <H>Submission not found</H>
        <Link href="/portal/recruiter/pipeline" className="text-sm underline">Back to pipeline</Link>
      </Card>
    );
  }
  const s = sub.data;
  const stage = s.stage as RecruiterStage;
  const b = bonus.data;

  const withdraw = async () => {
    const pendingNote = b && (b.status === "pending" || b.status === "disputed") ? " Your pending bonus for this candidate will be voided." : "";
    if (!window.confirm(`Withdraw this candidate from the requirement?${pendingNote} This cannot be undone.`)) return;
    setError(null);
    setBusy(true);
    try {
      await moveSubmission(s.id, "withdrawn", reason.trim());
      setMessage("Submission withdrawn.");
      sub.reload();
      events.reload();
      bonus.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/portal/recruiter/pipeline" className="text-xs text-muted hover:text-fg">← Pipeline</Link>
          <h1 className="text-xl font-semibold">{s.recruiter_candidates?.full_name ?? "Candidate"}</h1>
          <p className="text-sm text-muted">{s.hiring_requirements?.title ?? "Requirement"} · {s.hiring_requirements?.companies?.name ?? "Company"}</p>
        </div>
        <Badge tone={stage === "joined" ? "good" : stage === "rejected" || stage === "withdrawn" ? "bad" : "accent"}>{STAGE_LABEL[stage]}</Badge>
      </div>

      <section className={`${sectionCls} grid gap-3 text-sm sm:grid-cols-3`} aria-label="Submission facts">
        <div><div className="text-xs text-muted">Submitted</div>{fmtDateTime(s.submitted_at)}</div>
        <div><div className="text-xs text-muted">Last stage change</div>{fmtDateTime(s.stage_changed_at)}</div>
        <div><div className="text-xs text-muted">Agreed CTC (LPA)</div>{s.offer_ctc_lpa ?? "Not yet agreed"}</div>
        {b && (
          <div className="sm:col-span-3">
            <div className="text-xs text-muted">Bonus</div>
            {formatINR(b.amount_inr)} · <Badge tone={b.status === "paid" ? "good" : b.status === "void" || b.status === "disputed" ? "bad" : "warn"}>{BONUS_LABEL[b.status as BonusStatus]}</Badge>
            {b.status === "pending" && b.eligible_after && <span className="text-muted"> · eligible after {fmtDateTime(b.eligible_after)}</span>}
            <p className="mt-1 text-xs text-muted">A bonus is not payable because of an interview. It becomes eligible only after joining and any retention period.</p>
          </div>
        )}
      </section>

      <section className={sectionCls} aria-labelledby="timeline-heading">
        <h2 id="timeline-heading" className="mb-3 text-sm font-semibold">Timeline</h2>
        {events.loading ? <p className="text-sm text-muted">Loading timeline…</p> : (events.data ?? []).length === 0 ? <EmptyState>No events yet.</EmptyState> : (
          <ol className="space-y-3">
            {(events.data ?? []).map((ev) => (
              <li key={ev.id} className="border-l-2 border-line pl-3 text-sm">
                <div className="font-medium">
                  {ev.kind === "created" ? "Submitted" : ev.kind === "note" ? "Note" : `${STAGE_LABEL[(ev.from_stage ?? "submitted") as RecruiterStage] ?? ev.from_stage} → ${STAGE_LABEL[(ev.to_stage ?? "submitted") as RecruiterStage] ?? ev.to_stage}`}
                </div>
                {ev.body && <p className="whitespace-pre-line text-muted">{ev.body}</p>}
                <time className="text-xs text-muted" dateTime={ev.created_at}>{fmtDateTime(ev.created_at)}</time>
              </li>
            ))}
          </ol>
        )}
      </section>

      {canRecruiterWithdraw(stage) && (
        <section className={`${sectionCls} space-y-3`} aria-labelledby="withdraw-heading">
          <h2 id="withdraw-heading" className="text-sm font-semibold">Withdraw candidate</h2>
          <p className="text-xs text-muted">Use this if the candidate is no longer available or no longer wants to be considered. Open bonus terms are voided.</p>
          <TextAreaField id="wd-reason" label="Reason (optional)" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={2000} disabled={busy} />
          <Btn variant="primary" onClick={() => void withdraw()} disabled={busy}>{busy ? "Withdrawing…" : "Withdraw candidate"}</Btn>
        </section>
      )}
      <ErrorAlert message={error} />
      {message && <p role="status" className="text-sm text-good">{message}</p>}
    </div>
  );
}

"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn, H } from "@/components/ui";
import { Badge, EmptyState, ErrorAlert, SelectField, TextAreaField, TextField, fmtDate, fmtDateTime, sectionCls, useAsync, errorMessage } from "@/components/portal/hr/shared";
import { ConfirmAction, useAction } from "@/components/marketplace/projects/ConfirmAction";
import { MeetingStatusBadge, ProjectStatusBadge, ProposalStatusBadge } from "@/components/marketplace/projects/StatusBadges";
import { MessageThread } from "@/components/marketplace/projects/MessageThread";
import {
  getProject, listProjectAwards, respondAward, startProjectWork, addProjectUpdate, listProjectUpdates, listProjectMilestones,
  submitMilestone, listProjectMeetings, respondMeeting, listProjectChanges, requestProjectChange, decideChangeRequest,
  raiseProjectDispute, listProjectReviews, submitProjectReview, getMyProposal, listProposalRevisions,
} from "@/lib/marketplace/api";
import { getCompanyPublic } from "@/lib/marketplace/api-projects";
import { meetingActionsFor, meetingResponder, MAX_PROPOSAL_REVISIONS, PROJECT_REVIEW_KEYS, validateReviewScores, type MeetingStatus, type ProjectStatus } from "@/lib/marketplace/domain";
import { usePortalSession } from "@/lib/hiring/session";

export default function CompanyWorkspacePage() {
  return (
    <RoleGate allow={["hr"]}>
      <Workspace />
    </RoleGate>
  );
}

function Workspace() {
  const { id } = useParams<{ id: string }>();
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const isOwner = s.membership?.role === "owner";
  const project = useAsync(() => getProject(id), [id]);
  const awards = useAsync(() => listProjectAwards(id), [id]);
  const mine = useAsync(() => (companyId ? getMyProposal(id, companyId) : Promise.resolve(null)), [id, companyId]);
  const company = useAsync(() => (companyId ? getCompanyPublic(companyId) : Promise.resolve(null)), [companyId]);
  const award = (awards.data ?? []).find((a) => a.company_id === companyId && (a.status === "offered" || a.status === "accepted"))
    ?? (awards.data ?? []).find((a) => a.company_id === companyId);
  const accepted = award?.status === "accepted";
  const milestones = useAsync(() => (accepted ? listProjectMilestones(id) : Promise.resolve([])), [id, accepted]);
  const updates = useAsync(() => listProjectUpdates(id), [id]);
  const meetings = useAsync(() => listProjectMeetings(id), [id]);
  const changes = useAsync(() => listProjectChanges(id), [id]);
  const reviews = useAsync(() => listProjectReviews(id), [id]);
  const revisions = useAsync(() => (mine.data ? listProposalRevisions(mine.data.id) : Promise.resolve([])), [mine.data?.id]);
  const action = useAction();

  if (project.loading) return <p className="text-sm text-muted">Loading workspace…</p>;
  if (!project.data) {
    return (
      <div className="space-y-3">
        <ErrorAlert message={project.error ?? "Project not found."} />
        <Link href="/portal/hr/projects" className="text-sm underline">Back to my projects</Link>
      </div>
    );
  }
  const p = project.data;
  const status = p.status as ProjectStatus;
  if (!award) {
    return (
      <div className="space-y-3">
        <EmptyState>Your company has no award on this project. Open the project to see your proposal.</EmptyState>
        <Link href={`/portal/projects/${id}`} className="text-sm underline">Open project</Link>
      </div>
    );
  }
  const reloadAll = () => {
    project.reload();
    awards.reload();
    milestones.reload();
    updates.reload();
    meetings.reload();
    changes.reload();
    reviews.reload();
  };
  const myMeetings = (meetings.data ?? []).filter((m) => m.proposal_id === mine.data?.id);
  const myReview = (reviews.data ?? []).find((r) => r.reviewer_side === "company" && r.reviewer_id === s.userId);
  const clientReview = (reviews.data ?? []).find((r) => r.reviewer_side === "client" && r.moderation === "published");
  const canWork = status === "in_progress" || status === "in_review";

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/portal/hr/projects" className="text-xs text-muted hover:text-fg">← My projects</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold">{p.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <ProjectStatusBadge status={status} />
              {mine.data && <ProposalStatusBadge status={mine.data.status} />}
              <span>{company.data?.name ?? ""}</span>
            </div>
          </div>
        </div>
      </div>

      <ErrorAlert message={action.error ?? project.error} />
      {action.notice && <p role="status" className="text-sm text-good">{action.notice}</p>}

      <section aria-labelledby="award" className={`${sectionCls} space-y-3`}>
        <h2 id="award" className="text-sm font-semibold">Award</h2>
        <p className="text-sm">
          Agreed price {award.currency} {Number(award.agreed_price).toLocaleString("en-IN")} over {award.agreed_timeline_weeks} weeks.{" "}
          {award.status === "offered" ? "The client has offered this award." : "Accepted."}
        </p>
        {award.status === "offered" && (
          isOwner ? (
            <div className="flex flex-wrap gap-2">
              <Btn variant="primary" disabled={action.busy} onClick={() => action.run(async () => { await respondAward(award.id, true); reloadAll(); }, "Award accepted. Start the work when ready.")}>Accept award</Btn>
              <DeclineAward awardId={award.id} onDone={reloadAll} />
            </div>
          ) : (
            <p className="text-xs text-muted">Only the company owner can accept or decline this award.</p>
          )
        )}
        {accepted && status === "accepted" && isOwner && (
          <ConfirmAction label="Start work" variant="primary" question="Start work on this project? The client will be notified." onRun={() => startProjectWork(id)} onDone={reloadAll} />
        )}
      </section>

      {canWork && (
        <section aria-labelledby="updates" className={`${sectionCls} space-y-3`}>
          <h2 id="updates" className="text-sm font-semibold">Progress updates</h2>
          <PostUpdate projectId={id} onDone={reloadAll} />
          <ul className="space-y-2">
            {(updates.data ?? []).length === 0 && <EmptyState>No updates posted yet.</EmptyState>}
            {(updates.data ?? []).map((u) => (
              <li key={u.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                <div className="text-xs text-muted">{fmtDateTime(u.created_at)}</div>
                <p className="whitespace-pre-line">{u.body}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {accepted && (
        <section aria-labelledby="milestones" className={sectionCls}>
          <h2 id="milestones" className="mb-3 text-sm font-semibold">Milestones</h2>
          <ErrorAlert message={milestones.error} />
          {(milestones.data ?? []).length === 0 && <EmptyState>No milestones on this award. Confirm delivery with the client when the work is done.</EmptyState>}
          <ul className="space-y-3">
            {(milestones.data ?? []).map((m) => (
              <MilestoneRow key={m.id} m={m} canWork={canWork} onDone={reloadAll} disabled={action.busy} run={action.run} />
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="meetings" className={sectionCls}>
        <h2 id="meetings" className="mb-3 text-sm font-semibold">Meetings</h2>
        {myMeetings.length === 0 && <EmptyState>No meetings yet. The client requests meetings from the proposal comparison.</EmptyState>}
        <ul className="space-y-3">
          {myMeetings.map((m) => (
            <MeetingRow key={m.id} m={m} onDone={reloadAll} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="changes" className={`${sectionCls} space-y-3`}>
        <h2 id="changes" className="text-sm font-semibold">Change requests</h2>
        <ul className="space-y-2">
          {(changes.data ?? []).length === 0 && <EmptyState>No change requests.</EmptyState>}
          {(changes.data ?? []).map((c) => (
            <ChangeRow key={c.id} c={c} ownId={s.userId} onDone={reloadAll} />
          ))}
        </ul>
        {canWork && <RequestChange projectId={id} onDone={reloadAll} />}
      </section>

      {mine.data && mine.data.status !== "draft" && <MessageThread proposalId={mine.data.id} />}

      {["accepted", "in_progress", "in_review"].includes(status) && (
        <section aria-labelledby="dispute" className={`${sectionCls} space-y-3`}>
          <H>Raise a dispute</H>
          <DisputeBox projectId={id} onDone={reloadAll} />
        </section>
      )}

      {status === "completed" && (
        <section aria-labelledby="client-review" className={`${sectionCls} space-y-3`}>
          <h2 id="client-review" className="text-sm font-semibold">Ratings and reviews</h2>
          {myReview ? (
            <p className="text-sm">Your review of the client: {myReview.overall} of 5.</p>
          ) : (
            <CompanyReview projectId={id} onDone={reloadAll} />
          )}
          <div>
            <H>Client review of your company</H>
            {clientReview ? <p className="text-sm">{clientReview.overall} of 5. {clientReview.comment}</p> : <EmptyState>The client has not published a review yet.</EmptyState>}
          </div>
        </section>
      )}

      {mine.data && <p className="text-xs text-muted">Revision {mine.data.revision} of up to {MAX_PROPOSAL_REVISIONS}{(revisions.data ?? []).length ? `, ${revisions.data?.length} versions on record` : ""}. Company {company.data?.verification ?? ""}.</p>}
    </div>
  );
}

function DeclineAward({ awardId, onDone }: { awardId: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const action = useAction();
  if (!open) return <Btn onClick={() => setOpen(true)}>Decline award</Btn>;
  return (
    <div className="w-full space-y-2 rounded-lg border border-line p-3">
      <TextAreaField id="decline-note" label="Why are you declining? (shared with the client)" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
      <ErrorAlert message={action.error} />
      <div className="flex gap-2">
        <Btn disabled={action.busy} onClick={() => {
          if (!window.confirm("Decline this award? The project returns to the client.")) return;
          action.run(async () => { await respondAward(awardId, false, note.trim()); onDone(); }, "Award declined.");
        }}>Confirm decline</Btn>
        <Btn onClick={() => setOpen(false)}>Cancel</Btn>
      </div>
    </div>
  );
}

function PostUpdate({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const [body, setBody] = useState("");
  const action = useAction();
  return (
    <div className="space-y-2">
      <TextAreaField id="update-body" label="Post a progress update" rows={3} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
      <ErrorAlert message={action.error} />
      <Btn disabled={action.busy || body.trim().length === 0} onClick={() => action.run(async () => { await addProjectUpdate(projectId, body.trim()); setBody(""); onDone(); }, "Update posted.")}>Post update</Btn>
    </div>
  );
}

function MilestoneRow({
  m, canWork, onDone, disabled, run,
}: {
  m: { id: string; position: number; title: string; amount: number; due_date: string | null; status: string; review_note: string };
  canWork: boolean;
  onDone: () => void;
  disabled: boolean;
  run: (fn: () => Promise<void>, success?: string) => Promise<void>;
}) {
  const [note, setNote] = useState("");
  return (
    <li className="rounded-lg border border-line p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{m.position + 1}. {m.title}</span>
        <Badge tone={m.status === "approved" ? "good" : m.status === "rejected" ? "bad" : m.status === "submitted" ? "warn" : "muted"}>{m.status}</Badge>
      </div>
      <p className="text-xs text-muted">Amount {Number(m.amount).toLocaleString("en-IN")} · due {fmtDate(m.due_date)}</p>
      {m.review_note && <p className="mt-1 text-xs text-warn">Client: {m.review_note}</p>}
      {canWork && (m.status === "pending" || m.status === "rejected") && (
        <div className="mt-2 space-y-2">
          <TextField id={`msub-${m.id}`} label="Submission note" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          <Btn disabled={disabled} onClick={() => run(async () => { await submitMilestone(m.id, note.trim()); setNote(""); onDone(); }, "Milestone submitted for approval.")}>Submit for approval</Btn>
        </div>
      )}
    </li>
  );
}

function MeetingRow({
  m, onDone,
}: {
  m: { id: string; status: MeetingStatus; scheduled_at: string; proposed_by: "client" | "company"; time_zone: string; meeting_link: string | null; agenda: string };
  onDone: () => void;
}) {
  const [when, setWhen] = useState("");
  const [link, setLink] = useState(m.meeting_link ?? "");
  const action = useAction();
  const acts = meetingActionsFor(m.status, "company", m.proposed_by, new Date(m.scheduled_at), new Date());
  const responder = meetingResponder(m.status, m.proposed_by);
  const needsLink = acts.includes("accept") && !m.meeting_link;
  return (
    <li className="rounded-lg border border-line p-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium">{fmtDateTime(m.scheduled_at)} <span className="text-xs text-muted">({m.time_zone})</span></span>
        <MeetingStatusBadge status={m.status} />
      </div>
      {m.agenda && <p className="mt-1 text-xs text-muted">Agenda: {m.agenda}</p>}
      {m.meeting_link && <p className="mt-1 text-xs"><a className="underline" href={m.meeting_link} target="_blank" rel="noopener noreferrer">Meeting link</a></p>}
      {responder === "company" && <p className="mt-1 text-xs text-warn">Waiting for your answer.</p>}
      <ErrorAlert message={action.error} />
      {action.notice && <p role="status" className="text-xs text-good">{action.notice}</p>}
      {acts.length > 0 && (
        <div className="mt-2 space-y-2">
          {needsLink && <TextField id={`ml-${m.id}`} label="Meeting link (https) to accept" placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />}
          <div className="flex flex-wrap gap-2">
            {acts.includes("accept") && (
              <Btn variant="primary" disabled={action.busy || (needsLink && !link.trim())} onClick={() => action.run(async () => { await respondMeeting(m.id, "accept", { meeting_link: link.trim() || null }); onDone(); }, "Meeting accepted.")}>Accept</Btn>
            )}
            {acts.includes("propose") && (
              <div className="flex flex-wrap items-end gap-2">
                <TextField id={`mp-${m.id}`} label="Propose another time" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
                <Btn disabled={action.busy || !when} onClick={() => action.run(async () => { await respondMeeting(m.id, "propose", { scheduled_at: new Date(when).toISOString(), time_zone: m.time_zone }); setWhen(""); onDone(); }, "New time proposed.")}>Propose time</Btn>
              </div>
            )}
            {acts.includes("decline") && <ConfirmAction label="Decline" question="Decline this meeting?" onRun={() => respondMeeting(m.id, "decline")} onDone={onDone} />}
            {acts.includes("complete") && <Btn disabled={action.busy} onClick={() => action.run(async () => { await respondMeeting(m.id, "complete"); onDone(); }, "Marked as completed.")}>Mark completed</Btn>}
            {acts.includes("cancel") && <ConfirmAction label="Cancel meeting" question="Cancel this meeting?" onRun={() => respondMeeting(m.id, "cancel")} onDone={onDone} />}
          </div>
        </div>
      )}
    </li>
  );
}

function ChangeRow({ c, ownId, onDone }: { c: { id: string; requested_by: string | null; body: string; status: string; decision_note: string; created_at: string }; ownId: string | null; onDone: () => void }) {
  const [note, setNote] = useState("");
  const action = useAction();
  const mine = c.requested_by === ownId;
  return (
    <li className="rounded-lg border border-line px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone={c.status === "accepted" ? "good" : c.status === "rejected" ? "bad" : "warn"}>{c.status}</Badge>
        <span>{mine ? "Your request" : "Client request"} · {fmtDateTime(c.created_at)}</span>
      </div>
      <p className="mt-1 whitespace-pre-line">{c.body}</p>
      {c.decision_note && <p className="mt-1 text-xs text-muted">Decision: {c.decision_note}</p>}
      {!mine && c.status === "open" && (
        <div className="mt-2 space-y-2">
          <TextField id={`cn-${c.id}`} label="Note (optional)" maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
          <ErrorAlert message={action.error} />
          <div className="flex gap-2">
            <Btn variant="primary" disabled={action.busy} onClick={() => action.run(async () => { await decideChangeRequest(c.id, true, note.trim()); onDone(); }, "Change accepted.")}>Accept</Btn>
            <Btn disabled={action.busy} onClick={() => action.run(async () => { await decideChangeRequest(c.id, false, note.trim()); onDone(); }, "Change declined.")}>Decline</Btn>
          </div>
        </div>
      )}
    </li>
  );
}

function RequestChange({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const [body, setBody] = useState("");
  const action = useAction();
  return (
    <div className="space-y-2">
      <TextAreaField id="rc-body" label="Request a change (scope, timeline or price)" rows={3} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
      <ErrorAlert message={action.error} />
      <Btn disabled={action.busy || body.trim().length === 0} onClick={() => action.run(async () => { await requestProjectChange(projectId, body.trim()); setBody(""); onDone(); }, "Change request sent.")}>Send change request</Btn>
    </div>
  );
}

function DisputeBox({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <div className="space-y-2">
      <p className="text-xs text-muted">Use this only when the agreement cannot be resolved with the client. The project is frozen until an admin resolves it.</p>
      <TextAreaField id="pd-reason" label="Reason (at least 10 characters)" rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
      <ConfirmAction label="Raise dispute" question="Raise a dispute? The project will be frozen until an admin resolves it." disabled={reason.trim().length < 10} onRun={() => raiseProjectDispute(projectId, reason.trim())} onDone={() => { setReason(""); onDone(); }} />
    </div>
  );
}

function CompanyReview({ projectId, onDone }: { projectId: string; onDone: () => void }) {
  const keys = PROJECT_REVIEW_KEYS.company;
  const [scores, setScores] = useState<Record<string, number>>({});
  const [overall, setOverall] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const problem = validateReviewScores("company", scores, overall);
    if (problem) return setError(problem);
    setError(null);
    setBusy(true);
    try {
      await submitProjectReview(projectId, scores, overall, comment.trim());
      onDone();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted">Rate the client from 1 to 5. You can submit this once.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {keys.map((k) => (
          <SelectField key={k} id={`cr-${k}`} label={k.replace(/_/g, " ")} value={scores[k] ? String(scores[k]) : ""} onChange={(e) => setScores((s) => ({ ...s, [k]: Number(e.target.value) }))}>
            <option value="">Choose</option>
            {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
          </SelectField>
        ))}
        <SelectField id="cr-overall" label="Overall experience" value={overall ? String(overall) : ""} onChange={(e) => setOverall(Number(e.target.value))}>
          <option value="">Choose</option>
          {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
        </SelectField>
      </div>
      <TextAreaField id="cr-comment" label="Written review (optional)" rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
      <ErrorAlert message={error} />
      <Btn variant="primary" disabled={busy} onClick={submit}>{busy ? "Submitting…" : "Submit review"}</Btn>
    </div>
  );
}

"use client";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn, Card, H, Stat } from "@/components/ui";
import { Badge, EmptyState, ErrorAlert, TextAreaField, TextField, SelectField, errorMessage, fmtDate, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { ConfirmAction, useAction } from "@/components/marketplace/projects/ConfirmAction";
import { ProjectStatusBadge } from "@/components/marketplace/projects/StatusBadges";
import { ProjectFields, projectFromRow, validateProject, type ProjectFormValues } from "@/components/marketplace/projects/ProjectForm";
import {
  getProject, saveProject, projectTransition, listProjectAttachments, uploadProjectFile, listProjectAwards,
  listProjectMilestones, reviewMilestone, completeProject, listProjectUpdates, listProjectChanges, decideChangeRequest,
  requestProjectChange, raiseProjectDispute, listProjectReviews, submitProjectReview, getInterestCount, signedFileUrl, withdrawAward,
} from "@/lib/marketplace/api";
import { deleteDraftProject } from "@/lib/marketplace/api-projects";
import { validateReviewScores, PROJECT_REVIEW_KEYS, type ProjectStatus } from "@/lib/marketplace/domain";
import { usePortalSession } from "@/lib/hiring/session";

const MAX_FILE = 25 * 1024 * 1024;
const FILE_TYPES = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "image/png", "image/jpeg"];
const WORKSPACE: ProjectStatus[] = ["awarded", "accepted", "in_progress", "in_review", "completed", "disputed"];

export default function ClientProjectPage() {
  return (
    <RoleGate allow={["client"]}>
      <ClientProject />
    </RoleGate>
  );
}

function ClientProject() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const session = usePortalSession();
  const project = useAsync(() => getProject(id), [id]);
  const attachments = useAsync(() => listProjectAttachments(id), [id]);
  const interest = useAsync(() => getInterestCount(id), [id]);
  const awards = useAsync(() => listProjectAwards(id), [id]);
  const milestones = useAsync(() => listProjectMilestones(id), [id]);
  const updates = useAsync(() => listProjectUpdates(id), [id]);
  const changes = useAsync(() => listProjectChanges(id), [id]);
  const reviews = useAsync(() => listProjectReviews(id), [id]);
  const action = useAction();

  if (project.loading) return <p className="text-sm text-muted">Loading project…</p>;
  if (!project.data) {
    return (
      <div className="space-y-3">
        <ErrorAlert message={project.error ?? "Project not found."} />
        <Link href="/portal/client/projects" className="text-sm underline">Back to projects</Link>
      </div>
    );
  }
  const p = project.data;
  const status = p.status as ProjectStatus;
  const editable = status === "draft" || status === "paused";
  const reload = () => {
    project.reload();
    awards.reload();
    milestones.reload();
  };
  const awardRow = (awards.data ?? []).find((a) => a.status === "offered" || a.status === "accepted");
  const myReview = (reviews.data ?? []).find((r) => r.reviewer_id === session.userId);

  const lifecycle: { label: string; question: string; action: "publish" | "pause" | "resume" | "close" | "cancel"; variant?: "primary" }[] = [];
  if (status === "draft") lifecycle.push({ label: "Publish", question: "Publish this project? Verified companies will be able to submit proposals until the deadline.", action: "publish", variant: "primary" });
  if (status === "published") lifecycle.push({ label: "Pause", question: "Pause this project? Companies cannot submit new proposals until you resume.", action: "pause" });
  if (status === "paused") lifecycle.push({ label: "Resume", question: "Resume this project and reopen proposals?", action: "resume", variant: "primary" });
  if (status === "published" || status === "paused") lifecycle.push({ label: "Close", question: "Close this project? Open proposals will be marked not selected. This cannot be undone.", action: "close" });
  if (["draft", "published", "paused", "closed", "awarded"].includes(status)) {
    lifecycle.push({ label: "Cancel project", question: "Cancel this project? This cannot be undone.", action: "cancel" });
  }

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/portal/client/projects" className="text-xs text-muted hover:text-fg">← All projects</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold">{p.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <ProjectStatusBadge status={status} />
              <span>Deadline {fmtDateTime(p.proposal_deadline)}</span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/portal/client/projects/${p.id}/proposals`}><Btn variant="primary">Review proposals</Btn></Link>
          </div>
        </div>
      </div>

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Interested companies" value={interest.data ?? 0} />
        <Stat label="Budget" value={p.budget_min != null && p.budget_max != null ? `${p.currency} ${p.budget_min.toLocaleString("en-IN")}–${p.budget_max.toLocaleString("en-IN")}` : "Not set"} />
        <Stat label="Duration" value={p.duration_weeks ? `${p.duration_weeks} weeks` : "Not set"} />
      </section>

      <ErrorAlert message={action.error} />
      {action.notice && <p role="status" className="text-sm text-good">{action.notice}</p>}

      {lifecycle.length > 0 && (
        <section className={sectionCls} aria-labelledby="lifecycle">
          <h2 id="lifecycle" className="mb-3 text-sm font-semibold">Project actions</h2>
          <div className="flex flex-wrap gap-2">
            {lifecycle.map((a) => (
              <ConfirmAction
                key={a.action}
                label={a.label}
                question={a.question}
                variant={a.variant}
                onRun={() => projectTransition(p.id, a.action)}
                onDone={() => reload()}
              />
            ))}
            {status === "draft" && (
              <ConfirmAction
                label="Delete draft"
                question="Delete this draft permanently?"
                onRun={async () => {
                  await deleteDraftProject(p.id);
                  router.push("/portal/client/projects");
                }}
              />
            )}
          </div>
          <p className="mt-3 text-xs text-muted">Once a company is awarded, the project stays on the same record and moves through the workspace below.</p>
        </section>
      )}

      {editable && <EditSection key={p.updated_at} projectId={p.id} initial={projectFromRow(p)} onSaved={reload} />}
      {!editable && (
        <section className={sectionCls} aria-labelledby="brief">
          <h2 id="brief" className="mb-3 text-sm font-semibold">Brief</h2>
          <p className="whitespace-pre-line text-sm">{p.overview}</p>
          {p.requirements && <p className="mt-3 whitespace-pre-line text-sm">{p.requirements}</p>}
          <p className="mt-3 text-xs text-muted">The brief is locked while the project is {status.replace(/_/g, " ")}. Pause the project to edit it.</p>
        </section>
      )}

      <AttachmentsSection projectId={p.id} attachments={attachments.data ?? []} loading={attachments.loading} error={attachments.error} onChanged={attachments.reload} />

      {WORKSPACE.includes(status) && awardRow && (
        <section aria-labelledby="award" className={sectionCls}>
          <h2 id="award" className="mb-2 text-sm font-semibold">Award</h2>
          <p className="text-sm">
            {awardRow.status === "offered" ? "Offer sent. Waiting for the company owner to accept." : "Accepted by the company."}{" "}
            Agreed price {awardRow.currency} {Number(awardRow.agreed_price).toLocaleString("en-IN")}, {awardRow.agreed_timeline_weeks} weeks.
          </p>
          {awardRow.status === "offered" && (
            <div className="mt-3">
              <ConfirmAction label="Withdraw offer" question="Withdraw this offer? The company will be notified and the project reopens." onRun={() => withdrawAward(awardRow.id)} onDone={reload} />
            </div>
          )}
        </section>
      )}

      {WORKSPACE.includes(status) && (
        <Workspace
          project={p}
          status={status}
          milestones={milestones.data ?? []}
          milestonesLoading={milestones.loading}
          milestonesError={milestones.error}
          updates={updates.data ?? []}
          changes={changes.data ?? []}
          onChanged={() => {
            milestones.reload();
            changes.reload();
            project.reload();
          }}
        />
      )}

      {status === "completed" && (
        <ReviewSection
          projectId={p.id}
          myReview={myReview}
          reviews={reviews.data ?? []}
          loading={reviews.loading}
          error={reviews.error}
          onSubmitted={() => reviews.reload()}
        />
      )}
    </div>
  );
}

function EditSection({ projectId, initial, onSaved }: { projectId: string; initial: ProjectFormValues; onSaved: () => void }) {
  const [values, setValues] = useState<ProjectFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof ProjectFormValues>(key: K, value: ProjectFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => {
      const n = { ...e };
      delete n[key as string];
      return n;
    });
  };

  const save = async () => {
    setError(null);
    setNotice(null);
    const check = validateProject(values);
    if (!check.ok) {
      setErrors(check.errors);
      setError("Fix the highlighted fields to save.");
      return;
    }
    setBusy(true);
    try {
      await saveProject(projectId, check.data);
      setNotice("Changes saved.");
      onSaved();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={sectionCls} aria-labelledby="edit-project">
      <h2 id="edit-project" className="mb-4 text-sm font-semibold">Edit project</h2>
      <ProjectFields values={values} set={set} errors={errors} step={0} disabled={busy} />
      <div className="mt-4 space-y-2">
        <ErrorAlert message={error} />
        {notice && <p role="status" className="text-sm text-good">{notice}</p>}
        <div className="flex justify-end">
          <Btn variant="primary" onClick={save} disabled={busy}>{busy ? "Saving…" : "Save changes"}</Btn>
        </div>
      </div>
    </section>
  );
}

function AttachmentsSection({
  projectId, attachments, loading, error, onChanged,
}: {
  projectId: string;
  attachments: { id: string; file_name: string; kind: string; is_confidential: boolean; storage_path: string; size_bytes: number }[];
  loading: boolean;
  error: string | null;
  onChanged: () => void;
}) {
  const [kind, setKind] = useState<"reference" | "attachment">("reference");
  const [confidential, setConfidential] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const action = useAction();

  const upload = async () => {
    if (!file) return setLocalError("Choose a file to upload.");
    if (file.size > MAX_FILE) return setLocalError("Files must be 25 MB or smaller.");
    if (!FILE_TYPES.includes(file.type)) return setLocalError("Use a PDF, Word document, PNG or JPG.");
    setLocalError(null);
    await action.run(async () => {
      await uploadProjectFile(projectId, kind, file, confidential);
      setFile(null);
      onChanged();
    }, "File uploaded.");
  };

  const open = async (path: string) => {
    try {
      window.open(await signedFileUrl(path), "_blank", "noopener");
    } catch (e) {
      setLocalError(errorMessage(e));
    }
  };

  return (
    <section className={sectionCls} aria-labelledby="attachments">
      <h2 id="attachments" className="mb-3 text-sm font-semibold">Reference documents and attachments</h2>
      {loading && <p className="text-sm text-muted">Loading files…</p>}
      <ErrorAlert message={error} />
      {!loading && attachments.length === 0 && <EmptyState>No files yet.</EmptyState>}
      <ul className="mb-4 divide-y divide-line">
        {attachments.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="font-medium underline-offset-4 hover:underline" onClick={() => open(a.storage_path)}>{a.file_name}</button>
              <Badge tone="muted">{a.kind === "reference" ? "Reference" : "Attachment"}</Badge>
              {a.is_confidential && <Badge tone="warn">Confidential</Badge>}
            </div>
            <span className="text-xs text-muted">{(a.size_bytes / 1024 / 1024).toFixed(1)} MB</span>
          </li>
        ))}
      </ul>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <SelectField id="att-kind" label="Type" value={kind} onChange={(e) => setKind(e.target.value as "reference" | "attachment")}>
          <option value="reference">Reference document</option>
          <option value="attachment">Supporting attachment</option>
        </SelectField>
        <label className="block text-sm">
          <span className="mb-1 block text-xs font-medium text-muted">File (PDF, Word, PNG or JPG, 25 MB max)</span>
          <input type="file" accept=".pdf,.doc,.docx,image/png,image/jpeg" className="w-full text-sm" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
        </label>
        <Btn onClick={upload} disabled={action.busy}>{action.busy ? "Uploading…" : "Upload"}</Btn>
      </div>
      <label className="mt-3 flex items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-accent" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} />
        <span>
          <span className="font-medium">Confidential</span>
          <span className="block text-xs text-muted">Only shortlisted and awarded companies can open this file.</span>
        </span>
      </label>
      <div className="mt-3 space-y-1">
        <ErrorAlert message={localError ?? action.error} />
        {action.notice && <p role="status" className="text-sm text-good">{action.notice}</p>}
      </div>
    </section>
  );
}

function Workspace({
  project, status, milestones, milestonesLoading, milestonesError, updates, changes, onChanged,
}: {
  project: { id: string; title: string };
  status: ProjectStatus;
  milestones: { id: string; title: string; description: string; amount: number; due_date: string | null; status: string; submission_note: string; review_note: string; position: number }[];
  milestonesLoading: boolean;
  milestonesError: string | null;
  updates: { id: string; body: string; created_at: string }[];
  changes: { id: string; requested_by: string | null; body: string; status: string; decision_note: string; created_at: string }[];
  onChanged: () => void;
}) {
  const session = usePortalSession();
  const [reviewNote, setReviewNote] = useState<Record<string, string>>({});
  const [changeText, setChangeText] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [declineNote, setDeclineNote] = useState<Record<string, string>>({});
  const action = useAction();
  const allApproved = milestones.length > 0 && milestones.every((m) => m.status === "approved");
  const canDispute = ["awarded", "accepted", "in_progress", "in_review"].includes(status);

  return (
    <section aria-labelledby="workspace" className="space-y-6">
      <h2 id="workspace" className="text-sm font-semibold">Project workspace</h2>
      <ErrorAlert message={action.error} />
      {action.notice && <p role="status" className="text-sm text-good">{action.notice}</p>}

      <div className={sectionCls}>
        <H>Milestones</H>
        {milestonesLoading && <p className="text-sm text-muted">Loading milestones…</p>}
        <ErrorAlert message={milestonesError} />
        {!milestonesLoading && milestones.length === 0 && <EmptyState>This award has no milestones. The project can be completed once you confirm delivery.</EmptyState>}
        <ul className="space-y-3">
          {milestones.map((m) => (
            <li key={m.id} className="rounded-lg border border-line p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="font-medium">{m.position + 1}. {m.title}</span>
                  <span className="ml-2 text-xs text-muted">{Number(m.amount).toLocaleString("en-IN")} · due {fmtDate(m.due_date)}</span>
                </div>
                <Badge tone={m.status === "approved" ? "good" : m.status === "rejected" ? "bad" : m.status === "submitted" ? "warn" : "muted"}>{m.status}</Badge>
              </div>
              {m.submission_note && <p className="mt-2 text-xs text-muted">Company note: {m.submission_note}</p>}
              {m.review_note && <p className="mt-1 text-xs text-muted">Your note: {m.review_note}</p>}
              {m.status === "submitted" && (
                <div className="mt-3 space-y-2">
                  <TextAreaField id={`mn-${m.id}`} label="Note (required to reject)" rows={2} maxLength={1000} value={reviewNote[m.id] ?? ""} onChange={(e) => setReviewNote((s) => ({ ...s, [m.id]: e.target.value }))} />
                  <div className="flex flex-wrap gap-2">
                    <Btn variant="primary" disabled={action.busy} onClick={() => action.run(async () => { await reviewMilestone(m.id, true, reviewNote[m.id] ?? ""); onChanged(); }, "Milestone approved.")}>Approve</Btn>
                    <Btn disabled={action.busy} onClick={() => {
                      const note = (reviewNote[m.id] ?? "").trim();
                      if (!note) return action.setError("Explain what needs to change before rejecting.");
                      return action.run(async () => { await reviewMilestone(m.id, false, note); onChanged(); }, "Milestone sent back for changes.");
                    }}>Request changes</Btn>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <ConfirmAction
            label="Confirm project completed"
            question="Confirm the project is complete? Both sides can then leave a verified review."
            variant="primary"
            disabled={status !== "in_progress" && status !== "in_review"}
            onRun={() => completeProject(project.id)}
            onDone={onChanged}
          />
          {!allApproved && milestones.length > 0 && <span className="text-xs text-muted">Every milestone must be approved first.</span>}
        </div>
      </div>

      <div className={sectionCls}>
        <H>Progress updates from the company</H>
        {updates.length === 0 && <EmptyState>No updates yet.</EmptyState>}
        <ul className="space-y-2">
          {updates.map((u) => (
            <li key={u.id} className="rounded-lg border border-line px-3 py-2 text-sm">
              <div className="text-xs text-muted">{fmtDateTime(u.created_at)}</div>
              <p className="whitespace-pre-line">{u.body}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className={sectionCls}>
        <H>Change requests</H>
        <ul className="mb-3 space-y-2">
          {changes.length === 0 && <EmptyState>No change requests.</EmptyState>}
          {changes.map((c) => {
            const mine = c.requested_by === session.userId;
            return (
              <li key={c.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <Badge tone={c.status === "accepted" ? "good" : c.status === "rejected" ? "bad" : "warn"}>{c.status}</Badge>
                  <span>{mine ? "You requested" : "Company requested"} · {fmtDateTime(c.created_at)}</span>
                </div>
                <p className="mt-1 whitespace-pre-line">{c.body}</p>
                {c.decision_note && <p className="mt-1 text-xs text-muted">Decision: {c.decision_note}</p>}
                {!mine && c.status === "open" && (
                  <div className="mt-2 flex flex-wrap items-end gap-2">
                    <TextField id={`cd-${c.id}`} label="Note (optional)" maxLength={1000} value={declineNote[c.id] ?? ""} onChange={(e) => setDeclineNote((s) => ({ ...s, [c.id]: e.target.value }))} />
                    <Btn variant="primary" disabled={action.busy} onClick={() => action.run(async () => { await decideChangeRequest(c.id, true, declineNote[c.id] ?? ""); onChanged(); }, "Change accepted.")}>Accept</Btn>
                    <Btn disabled={action.busy} onClick={() => action.run(async () => { await decideChangeRequest(c.id, false, declineNote[c.id] ?? ""); onChanged(); }, "Change declined.")}>Decline</Btn>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <TextAreaField id="change-body" label="Request a change to scope, timeline or price" rows={3} maxLength={3000} value={changeText} onChange={(e) => setChangeText(e.target.value)} />
        <div className="mt-2">
          <Btn disabled={action.busy || changeText.trim().length === 0} onClick={() => action.run(async () => { await requestProjectChange(project.id, changeText.trim()); setChangeText(""); onChanged(); }, "Change request sent.")}>Send change request</Btn>
        </div>
      </div>

      {canDispute && (
        <div className={sectionCls}>
          <H>Raise a dispute</H>
          <p className="mb-2 text-xs text-muted">Use this only when the agreement cannot be resolved between you. An admin reviews disputes and the project is frozen until then.</p>
          <TextAreaField id="dispute-reason" label="Reason (at least 10 characters)" rows={3} maxLength={2000} value={disputeReason} onChange={(e) => setDisputeReason(e.target.value)} />
          <div className="mt-2">
            <ConfirmAction
              label="Raise dispute"
              question="Raise a dispute? The project will be frozen until an admin resolves it."
              disabled={disputeReason.trim().length < 10}
              onRun={() => raiseProjectDispute(project.id, disputeReason.trim())}
              onDone={() => { setDisputeReason(""); onChanged(); }}
            />
          </div>
        </div>
      )}
    </section>
  );
}

function ReviewSection({
  projectId, myReview, reviews, loading, error, onSubmitted,
}: {
  projectId: string;
  myReview: { overall: number; comment: string; scores: Record<string, number> } | undefined;
  reviews: { id: string; reviewer_side: "client" | "company"; overall: number; comment: string; moderation: string }[];
  loading: boolean;
  error: string | null;
  onSubmitted: () => void;
}) {
  const keys = PROJECT_REVIEW_KEYS.client;
  const [scores, setScores] = useState<Record<string, number>>({});
  const [overall, setOverall] = useState(0);
  const [comment, setComment] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const companyReview = reviews.find((r) => r.reviewer_side === "company" && r.moderation === "published");

  const submit = async () => {
    const problem = validateReviewScores("client", scores, overall);
    if (problem) return setLocalError(problem);
    setLocalError(null);
    setBusy(true);
    try {
      await submitProjectReview(projectId, scores, overall, comment.trim());
      setNotice("Review submitted. Thank you.");
      onSubmitted();
    } catch (e) {
      setLocalError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="reviews" className={sectionCls}>
      <h2 id="reviews" className="mb-3 text-sm font-semibold">Ratings and reviews</h2>
      {loading && <p className="text-sm text-muted">Loading reviews…</p>}
      <ErrorAlert message={error} />
      {myReview ? (
        <Card className="text-sm">
          <p className="font-medium">Your review: {myReview.overall} of 5</p>
          {myReview.comment && <p className="mt-1 text-muted">{myReview.comment}</p>}
        </Card>
      ) : (
        <div className="space-y-4">
          <p className="text-xs text-muted">Rate the company from 1 to 5 on each dimension. You can submit this once.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {keys.map((k) => (
              <SelectField key={k} id={`rv-${k}`} label={k.replace(/_/g, " ")} value={scores[k] ? String(scores[k]) : ""} onChange={(e) => setScores((s) => ({ ...s, [k]: Number(e.target.value) }))}>
                <option value="">Choose</option>
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </SelectField>
            ))}
            <SelectField id="rv-overall" label="Overall experience" value={overall ? String(overall) : ""} onChange={(e) => setOverall(Number(e.target.value))}>
              <option value="">Choose</option>
              {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
            </SelectField>
          </div>
          <TextAreaField id="rv-comment" label="Written review (optional)" rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} />
          <ErrorAlert message={localError} />
          {notice && <p role="status" className="text-sm text-good">{notice}</p>}
          <Btn variant="primary" onClick={submit} disabled={busy}>{busy ? "Submitting…" : "Submit review"}</Btn>
        </div>
      )}
      <div className="mt-6">
        <H>Company review of you</H>
        {companyReview ? (
          <p className="text-sm">{companyReview.overall} of 5. {companyReview.comment}</p>
        ) : (
          <EmptyState>The company has not published a review yet.</EmptyState>
        )}
      </div>
    </section>
  );
}

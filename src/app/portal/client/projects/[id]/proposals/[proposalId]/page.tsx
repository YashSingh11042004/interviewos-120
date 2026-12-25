"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn } from "@/components/ui";
import { EmptyState, ErrorAlert, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { ConfirmAction } from "@/components/marketplace/projects/ConfirmAction";
import { ProposalStatusBadge, VerificationBadge } from "@/components/marketplace/projects/StatusBadges";
import { MessageThread } from "@/components/marketplace/projects/MessageThread";
import { getProposal, getProject, listProposalRevisions, listProjectAwards, clientReviewProposal, awardProject, getCompanyProjectStats } from "@/lib/marketplace/api";
import { getCompanyPublic } from "@/lib/marketplace/api-projects";

export default function ClientProposalPage() {
  return (
    <RoleGate allow={["client"]}>
      <ClientProposal />
    </RoleGate>
  );
}

function ClientProposal() {
  const { id, proposalId } = useParams<{ id: string; proposalId: string }>();
  const proposal = useAsync(() => getProposal(proposalId), [proposalId]);
  const project = useAsync(() => getProject(id), [id]);
  const revisions = useAsync(() => listProposalRevisions(proposalId), [proposalId]);
  const awards = useAsync(() => listProjectAwards(id), [id]);
  const p = proposal.data;
  const company = useAsync(() => (p ? getCompanyPublic(p.company_id) : Promise.resolve(null)), [p?.company_id]);
  const stats = useAsync(() => (p ? getCompanyProjectStats(p.company_id) : Promise.resolve(null)), [p?.company_id]);

  if (proposal.loading) return <p className="text-sm text-muted">Loading proposal…</p>;
  if (!p) {
    return (
      <div className="space-y-3">
        <ErrorAlert message={proposal.error ?? "Proposal not found."} />
        <Link href={`/portal/client/projects/${id}/proposals`} className="text-sm underline">Back to proposals</Link>
      </div>
    );
  }
  const reviewOpen = project.data?.status === "published" || project.data?.status === "paused";
  const canReview = reviewOpen && (p.status === "submitted" || p.status === "shortlisted");
  const hasActiveAward = (awards.data ?? []).some((a) => a.status === "offered" || a.status === "accepted");
  const reload = () => {
    proposal.reload();
    project.reload();
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href={`/portal/client/projects/${id}/proposals`} className="text-xs text-muted hover:text-fg">← All proposals</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold">{company.data?.name ?? "Company"}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <ProposalStatusBadge status={p.status} />
              {company.data && <VerificationBadge status={company.data.verification} />}
              <span>Revision {p.revision}</span>
              <span>Submitted {fmtDateTime(p.submitted_at)}</span>
            </div>
          </div>
        </div>
      </div>

      <section aria-label="Key terms" className={sectionCls}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-xs text-muted">Quotation</dt><dd className="font-semibold tabular-nums">{p.price != null ? `${p.currency} ${Number(p.price).toLocaleString("en-IN")}` : "—"}</dd></div>
          <div><dt className="text-xs text-muted">Estimated duration</dt><dd className="font-semibold">{p.timeline_weeks ? `${p.timeline_weeks} weeks` : "—"}</dd></div>
          <div><dt className="text-xs text-muted">Proposed start</dt><dd className="font-semibold">{p.proposed_start ?? "—"}</dd></div>
          <div><dt className="text-xs text-muted">Valid until</dt><dd className="font-semibold">{p.valid_until ?? "—"}</dd></div>
          <div><dt className="text-xs text-muted">Rating</dt><dd className="font-semibold">{stats.data?.avg_rating != null ? `${Number(stats.data.avg_rating).toFixed(1)} of 5 (${stats.data.review_count})` : "No ratings yet"}</dd></div>
          <div><dt className="text-xs text-muted">Completed projects</dt><dd className="font-semibold">{stats.data?.completed_projects ?? 0}</dd></div>
        </dl>
      </section>

      {canReview && (
        <section aria-label="Review actions" className={sectionCls}>
          <h2 className="mb-3 text-sm font-semibold">Your decision</h2>
          <div className="flex flex-wrap gap-2">
            {p.status === "submitted" && (
              <Btn disabled={revisions.loading} onClick={async () => { await clientReviewProposal(p.id, "shortlist"); reload(); }}>Shortlist</Btn>
            )}
            {p.status === "shortlisted" && (
              <Btn onClick={async () => { await clientReviewProposal(p.id, "unshortlist"); reload(); }}>Unshortlist</Btn>
            )}
            <ConfirmAction label="Reject" question="Reject this proposal? The company will be told it was not selected." onRun={() => clientReviewProposal(p.id, "reject")} onDone={reload} />
            {p.status === "shortlisted" && !hasActiveAward && (
              <ConfirmAction
                label="Award project"
                variant="primary"
                question={`Award this project to ${company.data?.name ?? "this company"}? The company must accept before work starts.`}
                onRun={() => awardProject(id, p.id)}
                onDone={reload}
              />
            )}
          </div>
          <p className="mt-3 text-xs text-muted">Use the comparison page to ask for clarification, request a revision, or schedule a meeting.</p>
        </section>
      )}

      <section aria-labelledby="scope" className={`${sectionCls} space-y-4`}>
        <h2 id="scope" className="text-sm font-semibold">Proposal</h2>
        <Block title="Understanding of the project" text={p.understanding} />
        <Block title="Proposed solution" text={p.solution} />
        <Block title="Technical approach" text={p.technical_approach} />
        <Block title="Scope of work" text={p.scope} />
        <Block title="Deliverables" text={p.deliverables} />
        <Block title="Relevant experience" text={p.relevant_experience} />
        <Block title="Payment schedule" text={p.payment_schedule} />
        <Block title="Assumptions" text={p.assumptions} />
        <Block title="Exclusions" text={p.exclusions} />
      </section>

      <section aria-labelledby="team" className={sectionCls}>
        <h2 id="team" className="mb-2 text-sm font-semibold">Proposed team and portfolio</h2>
        {p.team_composition?.length ? (
          <ul className="list-disc pl-5 text-sm">{p.team_composition.map((t, i) => <li key={i}>{t.count} × {t.role}</li>)}</ul>
        ) : <p className="text-sm text-muted">No team listed.</p>}
        {p.portfolio_refs?.length ? (
          <ul className="mt-2 list-disc pl-5 text-sm">{p.portfolio_refs.map((r) => <li key={r} className="break-all">{r}</li>)}</ul>
        ) : null}
      </section>

      <section aria-labelledby="milestones" className={sectionCls}>
        <h2 id="milestones" className="mb-2 text-sm font-semibold">Milestones and payment</h2>
        {p.milestones?.length ? (
          <ol className="space-y-2 text-sm">
            {p.milestones.map((m, i) => (
              <li key={i} className="rounded-lg border border-line px-3 py-2">
                <span className="font-medium">{m.title}</span> · {Number(m.amount).toLocaleString("en-IN")} {p.currency} · due {m.due_date ?? "not set"}
                {m.description && <p className="text-xs text-muted">{m.description}</p>}
              </li>
            ))}
          </ol>
        ) : <EmptyState>No milestones proposed. Payment follows the schedule in the proposal.</EmptyState>}
      </section>

      <section aria-labelledby="versions" className={sectionCls}>
        <h2 id="versions" className="mb-2 text-sm font-semibold">Version history</h2>
        <ErrorAlert message={revisions.error} />
        {(revisions.data ?? []).length === 0 && <EmptyState>No versions recorded yet.</EmptyState>}
        <ul className="divide-y divide-line text-sm">
          {(revisions.data ?? []).map((r) => (
            <li key={r.revision} className="flex flex-wrap justify-between gap-2 py-2">
              <span className="font-medium">Revision {r.revision}</span>
              <span className="text-muted">{fmtDateTime(r.created_at)} · {String(r.snapshot.price ?? "")} {String(r.snapshot.currency ?? "")} · {String(r.snapshot.timeline_weeks ?? "")} weeks</span>
            </li>
          ))}
        </ul>
      </section>

      <MessageThread proposalId={p.id} />
    </div>
  );
}

function Block({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <h3 className="text-xs font-semibold text-muted">{title}</h3>
      <p className="mt-1 whitespace-pre-line text-sm">{text || "Not stated."}</p>
    </div>
  );
}

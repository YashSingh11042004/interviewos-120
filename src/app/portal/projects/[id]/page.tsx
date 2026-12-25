"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn } from "@/components/ui";
import { EmptyState, ErrorAlert, fmtDate, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { ConfirmAction, useAction } from "@/components/marketplace/projects/ConfirmAction";
import { ProjectStatusBadge, ProposalStatusBadge, VerificationBadge } from "@/components/marketplace/projects/StatusBadges";
import { MessageThread } from "@/components/marketplace/projects/MessageThread";
import { ProposalEditor } from "@/components/marketplace/projects/ProposalEditor";
import {
  getProject, listProjectAttachments, getMyProposal, withdrawProposal, expressInterest, getInterestCount, signedFileUrl, listProposalRevisions,
} from "@/lib/marketplace/api";
import { getCompanyPublic } from "@/lib/marketplace/api-projects";
import { hasInterest } from "@/lib/marketplace/api-projects";
import { canSaveProposal, CATEGORY_LABEL, MAX_PROPOSAL_REVISIONS, type ProjectStatus } from "@/lib/marketplace/domain";
import { usePortalSession } from "@/lib/hiring/session";

export default function CompanyProjectPage() {
  return (
    <RoleGate allow={["hr"]}>
      <CompanyProject />
    </RoleGate>
  );
}

function CompanyProject() {
  const { id } = useParams<{ id: string }>();
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const project = useAsync(() => getProject(id), [id]);
  const company = useAsync(() => (companyId ? getCompanyPublic(companyId) : Promise.resolve(null)), [companyId]);
  const attachments = useAsync(() => listProjectAttachments(id), [id]);
  const mine = useAsync(() => (companyId ? getMyProposal(id, companyId) : Promise.resolve(null)), [id, companyId]);
  const interested = useAsync(() => (companyId ? hasInterest(id, companyId) : Promise.resolve(false)), [id, companyId]);
  const interestCount = useAsync(() => getInterestCount(id), [id]);
  const revisions = useAsync(() => (mine.data && mine.data.status !== "draft" ? listProposalRevisions(mine.data.id) : Promise.resolve([])), [mine.data?.id, mine.data?.status]);
  const action = useAction();
  const [notice, setNotice] = useState<string | null>(null);

  if (project.loading) return <p className="text-sm text-muted">Loading project…</p>;
  if (!project.data) {
    return (
      <div className="space-y-3">
        <ErrorAlert message={project.error ?? "This project is not available to your company."} />
        <Link href="/portal/projects" className="text-sm underline">Back to the marketplace</Link>
      </div>
    );
  }
  const p = project.data;
  const status = p.status as ProjectStatus;
  const verified = company.data?.verification === "verified";
  const prop = mine.data;
  const isOwner = s.membership?.role === "owner";
  const gate = canSaveProposal({
    projectStatus: status,
    proposalStatus: prop ? (prop.status as "draft" | "submitted" | "shortlisted" | "rejected" | "withdrawn" | "awarded" | "not_selected") : "none",
    deadlineIso: p.proposal_deadline,
    revision: prop?.revision ?? 0,
    now: new Date(),
  });
  const canEdit = verified && gate.ok && (!prop || prop.status === "draft" || prop.status === "submitted" || prop.status === "shortlisted");
  const reason = !verified
    ? "Your company must be verified before it can bid."
    : !gate.ok ? gate.reason : prop && prop.revision >= MAX_PROPOSAL_REVISIONS ? "Revision limit reached." : undefined;

  const reloadAll = () => {
    mine.reload();
    revisions.reload();
    interestCount.reload();
    setNotice(null);
  };

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/portal/projects" className="text-xs text-muted hover:text-fg">← Marketplace</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-1">
            <h1 className="text-xl font-semibold">{p.title}</h1>
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <ProjectStatusBadge status={status} />
              <span>{CATEGORY_LABEL[p.category]}</span>
              <span>Deadline {fmtDateTime(p.proposal_deadline)}</span>
              <span>{interestCount.data ?? 0} interested compan{(interestCount.data ?? 0) === 1 ? "y" : "ies"}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {company.data && <VerificationBadge status={company.data.verification} />}
            {verified && !interested.data && (
              <Btn disabled={action.busy} onClick={() => action.run(async () => { await expressInterest(id); interested.reload(); interestCount.reload(); }, "Interest recorded.")}>Express interest</Btn>
            )}
            {interested.data && <span className="text-xs text-muted">You have expressed interest</span>}
          </div>
        </div>
      </div>

      <ErrorAlert message={project.error ?? action.error} />
      {action.notice && <p role="status" className="text-sm text-good">{action.notice}</p>}

      <section aria-labelledby="brief" className={`${sectionCls} space-y-4`}>
        <h2 id="brief" className="text-sm font-semibold">Brief</h2>
        <div>
          <h3 className="text-xs font-semibold text-muted">Overview</h3>
          <p className="mt-1 whitespace-pre-line text-sm">{p.overview}</p>
        </div>
        {p.requirements && (
          <div>
            <h3 className="text-xs font-semibold text-muted">Detailed requirements</h3>
            <p className="mt-1 whitespace-pre-line text-sm">{p.requirements}</p>
          </div>
        )}
        {p.deliverables && (
          <div>
            <h3 className="text-xs font-semibold text-muted">Expected deliverables</h3>
            <p className="mt-1 whitespace-pre-line text-sm">{p.deliverables}</p>
          </div>
        )}
        {p.scope && (
          <div>
            <h3 className="text-xs font-semibold text-muted">Scope</h3>
            <p className="mt-1 whitespace-pre-line text-sm">{p.scope}</p>
          </div>
        )}
        <dl className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-xs text-muted">Budget</dt><dd className="font-medium">{p.budget_min != null && p.budget_max != null ? `${p.currency} ${p.budget_min.toLocaleString("en-IN")} to ${p.budget_max.toLocaleString("en-IN")}` : "Not stated"}</dd></div>
          <div><dt className="text-xs text-muted">Duration</dt><dd className="font-medium">{p.duration_weeks ? `${p.duration_weeks} weeks` : "Not stated"}</dd></div>
          <div><dt className="text-xs text-muted">Work mode</dt><dd className="font-medium capitalize">{p.work_mode}</dd></div>
          <div><dt className="text-xs text-muted">Client</dt><dd className="font-medium">{p.client_name}</dd></div>
          <div><dt className="text-xs text-muted">Location</dt><dd className="font-medium">{p.location ?? "Not stated"}</dd></div>
          <div><dt className="text-xs text-muted">Start</dt><dd className="font-medium">{fmtDate(p.start_date)}</dd></div>
          <div><dt className="text-xs text-muted">NDA</dt><dd className="font-medium">{p.nda_required ? "Required" : "Not required"}</dd></div>
          <div><dt className="text-xs text-muted">Technologies</dt><dd className="font-medium">{p.technologies.join(", ") || "Not stated"}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="files" className={sectionCls}>
        <h2 id="files" className="mb-3 text-sm font-semibold">Reference documents</h2>
        <ErrorAlert message={attachments.error} />
        {attachments.loading && <p className="text-sm text-muted">Loading files…</p>}
        {!attachments.loading && (attachments.data ?? []).length === 0 && <EmptyState>No documents shared.</EmptyState>}
        <ul className="divide-y divide-line">
          {(attachments.data ?? []).map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <button type="button" className="font-medium underline-offset-4 hover:underline" onClick={async () => {
                try { window.open(await signedFileUrl(a.storage_path), "_blank", "noopener"); } catch (e) { action.setError(e instanceof Error ? e.message : "Could not open the file."); }
              }}>{a.file_name}</button>
              <span className="text-xs text-muted">{a.is_confidential ? "Confidential" : "Shared"}</span>
            </li>
          ))}
        </ul>
      </section>

      {verified && (
        <section aria-labelledby="my-proposal" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="my-proposal" className="text-sm font-semibold">Your company&apos;s proposal</h2>
            {prop && <ProposalStatusBadge status={prop.status} />}
          </div>
          {prop && prop.status !== "draft" && (
            <div className={`${sectionCls} text-sm`}>
              <p>Revision {prop.revision} of up to {MAX_PROPOSAL_REVISIONS}. Submitted {fmtDateTime(prop.submitted_at)}.</p>
              {(revisions.data ?? []).length > 1 && (
                <p className="mt-1 text-xs text-muted">Earlier versions: {(revisions.data ?? []).slice(0, -1).map((r) => `#${r.revision} (${String(r.snapshot.price ?? "")})`).join(", ")}</p>
              )}
              {["submitted", "shortlisted"].includes(prop.status) && (
                <div className="mt-3">
                  <ConfirmAction label="Withdraw proposal" question="Withdraw this proposal? You cannot resubmit to this project after withdrawing." onRun={() => withdrawProposal(prop.id, "Withdrawn by company")} onDone={reloadAll} />
                </div>
              )}
              {prop.status === "awarded" && <p className="mt-2 text-xs text-muted">This proposal has been awarded. Continue in your project workspace.</p>}
            </div>
          )}
          {notice && <p role="status" className="text-sm text-good">{notice}</p>}
          <ProposalEditor
            key={prop?.id ?? "new"}
            projectId={id}
            projectCurrency={p.currency}
            existing={prop && prop.status !== "withdrawn" && prop.status !== "not_selected" ? prop : null}
            canEdit={canEdit}
            reason={reason}
            onSaved={(_id, submitted) => {
              setNotice(submitted ? "Proposal submitted." : "Draft saved.");
              reloadAll();
            }}
          />
          {prop && prop.status !== "draft" && <MessageThread proposalId={prop.id} />}
          {!isOwner && prop && <p className="text-xs text-muted">Only the company owner can accept an award; any member can prepare proposals.</p>}
        </section>
      )}

      {!verified && (
        <div className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm">
          {company.data ? "Your company is not verified yet, so it cannot submit proposals. You can still read the brief." : "Loading company status…"}
        </div>
      )}
    </div>
  );
}

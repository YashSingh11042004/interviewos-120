"use client";
import Link from "next/link";
import { RoleGate } from "@/components/portal/PortalShell";
import { EmptyState, ErrorAlert, fmtDate, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { ProjectStatusBadge, ProposalStatusBadge } from "@/components/marketplace/projects/StatusBadges";
import { listProposalsForCompany, listProjectsByIds, listCompanyAwards } from "@/lib/marketplace/api-projects";
import { usePortalSession } from "@/lib/hiring/session";
import type { ProjectStatus } from "@/lib/marketplace/domain";

export default function CompanyProjectsPage() {
  return (
    <RoleGate allow={["hr"]}>
      <Participation />
    </RoleGate>
  );
}

function Participation() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const data = useAsync(async () => {
    if (!companyId) return null;
    const [proposals, awards] = await Promise.all([listProposalsForCompany(companyId), listCompanyAwards(companyId)]);
    const ids = Array.from(new Set(proposals.map((p) => p.project_id)));
    const projects = await listProjectsByIds(ids);
    return { proposals, awards, projects };
  }, [companyId]);

  const titleOf = new Map((data.data?.projects ?? []).map((p) => [p.id, p]));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">My projects</h1>
          <p className="text-sm text-muted">Proposals your company has submitted and the projects it has been awarded.</p>
        </div>
        <Link href="/portal/projects" className="text-sm font-semibold text-accent underline-offset-4 hover:underline">Browse the marketplace</Link>
      </div>
      <ErrorAlert message={data.error} />
      {data.loading && <p className="text-sm text-muted">Loading your projects…</p>}
      {!data.loading && (data.data?.proposals ?? []).length === 0 && (
        <EmptyState>No proposals yet. Browse the marketplace to find a project to bid on.</EmptyState>
      )}
      {(data.data?.proposals ?? []).length > 0 && (
        <ul className="space-y-3" aria-label="Proposals and awards">
          {(data.data?.proposals ?? []).map((pr) => {
            const project = titleOf.get(pr.project_id);
            const award = (data.data?.awards ?? []).find((a) => a.proposal_id === pr.id);
            const workspace = award && (award.status === "offered" || award.status === "accepted");
            return (
              <li key={pr.id} className={`${sectionCls} flex flex-wrap items-center justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <Link href={workspace ? `/portal/hr/projects/${pr.project_id}` : `/portal/projects/${pr.project_id}`} className="font-semibold underline-offset-4 hover:underline">
                    {project?.title ?? "Project"}
                  </Link>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <ProposalStatusBadge status={pr.status} />
                    {project && <ProjectStatusBadge status={project.status as ProjectStatus} />}
                    <span>{pr.price != null ? `${pr.currency} ${Number(pr.price).toLocaleString("en-IN")}` : "No quote yet"}</span>
                    <span>{pr.timeline_weeks ? `${pr.timeline_weeks} weeks` : ""}</span>
                    <span>Updated {fmtDate(pr.updated_at)}</span>
                  </div>
                </div>
                <div className="text-xs">
                  {award?.status === "offered" && <span className="font-semibold text-warn">Award waiting for your owner to accept</span>}
                  {award?.status === "accepted" && <span className="font-semibold text-good">Awarded and accepted</span>}
                  {!award && pr.status === "draft" && <Link href={`/portal/projects/${pr.project_id}`} className="font-semibold text-accent underline-offset-4 hover:underline">Continue draft</Link>}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

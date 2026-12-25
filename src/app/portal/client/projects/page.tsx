"use client";
import Link from "next/link";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn } from "@/components/ui";
import { EmptyState, ErrorAlert, fmtDate, useAsync } from "@/components/portal/hr/shared";
import { ProjectStatusBadge } from "@/components/marketplace/projects/StatusBadges";
import { listMyProjects } from "@/lib/marketplace/api";
import { usePortalSession } from "@/lib/hiring/session";
import { CATEGORY_LABEL, type ProjectStatus } from "@/lib/marketplace/domain";

export default function ClientProjectsPage() {
  return (
    <RoleGate allow={["client"]}>
      <ClientProjects />
    </RoleGate>
  );
}

function ClientProjects() {
  const s = usePortalSession();
  const projects = useAsync(() => (s.userId ? listMyProjects(s.userId) : Promise.resolve([])), [s.userId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Projects</h1>
          <p className="text-sm text-muted">Drafts, published projects and projects in progress.</p>
        </div>
        <Link href="/portal/client/projects/new"><Btn variant="primary">New project</Btn></Link>
      </div>
      <ErrorAlert message={projects.error} />
      {projects.loading && <p className="text-sm text-muted">Loading projects…</p>}
      {!projects.loading && (projects.data ?? []).length === 0 && (
        <EmptyState>No projects yet. <Link href="/portal/client/projects/new" className="underline">Create your first project</Link>.</EmptyState>
      )}
      {(projects.data ?? []).length > 0 && (
        <>
          <div className="hidden overflow-x-auto rounded-2xl border border-line bg-panel md:block">
            <table className="w-full text-left text-sm">
              <caption className="sr-only">Your projects</caption>
              <thead className="border-b border-line text-xs text-muted">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">Title</th>
                  <th scope="col" className="px-4 py-3 font-medium">Category</th>
                  <th scope="col" className="px-4 py-3 font-medium">Budget</th>
                  <th scope="col" className="px-4 py-3 font-medium">Deadline</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {(projects.data ?? []).map((p) => (
                  <tr key={p.id} className="hover:bg-panel2">
                    <td className="px-4 py-3">
                      <Link href={`/portal/client/projects/${p.id}`} className="font-medium underline-offset-4 hover:underline">{p.title}</Link>
                    </td>
                    <td className="px-4 py-3 text-muted">{CATEGORY_LABEL[p.category]}</td>
                    <td className="px-4 py-3 tabular-nums">{p.budget_min != null && p.budget_max != null ? `${p.currency} ${p.budget_min.toLocaleString("en-IN")} to ${p.budget_max.toLocaleString("en-IN")}` : "Not set"}</td>
                    <td className="px-4 py-3 text-muted">{fmtDate(p.proposal_deadline)}</td>
                    <td className="px-4 py-3"><ProjectStatusBadge status={p.status as ProjectStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="space-y-3 md:hidden" aria-label="Your projects">
            {(projects.data ?? []).map((p) => (
              <li key={p.id} className="rounded-2xl border border-line bg-panel p-4 space-y-2">
                <Link href={`/portal/client/projects/${p.id}`} className="font-medium underline-offset-4 hover:underline">{p.title}</Link>
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <ProjectStatusBadge status={p.status as ProjectStatus} />
                  <span>{CATEGORY_LABEL[p.category]}</span>
                  <span>Deadline {fmtDate(p.proposal_deadline)}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

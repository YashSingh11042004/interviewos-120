"use client";
import Link from "next/link";
import { useMemo } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn, Card, H, Stat } from "@/components/ui";
import { EmptyState, ErrorAlert, fmtDateTime, useAsync } from "@/components/portal/hr/shared";
import { ProjectStatusBadge } from "@/components/marketplace/projects/StatusBadges";
import { listMyProjects, getClientProfile } from "@/lib/marketplace/api";
import { countProjectProposals, listRecentMessagesForProjects } from "@/lib/marketplace/api-projects";
import { usePortalSession } from "@/lib/hiring/session";
import { PROJECT_STATUS_LABEL, type ProjectStatus } from "@/lib/marketplace/domain";

const AWARDED: ProjectStatus[] = ["awarded", "accepted", "in_progress", "in_review", "completed"];

export default function ClientDashboardPage() {
  return (
    <RoleGate allow={["client"]}>
      <ClientDashboard />
    </RoleGate>
  );
}

function ClientDashboard() {
  const s = usePortalSession();
  const uid = s.userId;

  const data = useAsync(async () => {
    if (!uid) return null;
    const [profile, projects] = await Promise.all([getClientProfile(uid), listMyProjects(uid)]);
    const biddable = projects.filter((p) => p.status !== "draft");
    const counts = await Promise.all(biddable.map((p) => countProjectProposals(p.id)));
    const total = counts.reduce((a, b) => a + b, 0);
    const messages = await listRecentMessagesForProjects(projects.map((p) => p.id), 10);
    return { profile, projects, proposals: total, messages };
  }, [uid]);

  const byStatus = useMemo(() => {
    const map = new Map<ProjectStatus, number>();
    for (const p of data.data?.projects ?? []) map.set(p.status, (map.get(p.status) ?? 0) + 1);
    return map;
  }, [data.data]);

  if (data.loading) return <p className="text-sm text-muted">Loading dashboard…</p>;

  const projects = data.data?.projects ?? [];
  const titleOf = new Map(projects.map((p) => [p.id, p.title]));
  const awarded = projects.filter((p) => AWARDED.includes(p.status)).length;
  const completed = projects.filter((p) => p.status === "completed").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Client dashboard</h1>
          <p className="text-sm text-muted">Projects you have published, the proposals they received, and what needs your attention.</p>
        </div>
        <Link href="/portal/client/projects/new"><Btn variant="primary">New project</Btn></Link>
      </div>

      <ErrorAlert message={data.error} />

      {data.data && !data.data.profile && (
        <Card className="space-y-2">
          <H>Complete your client profile</H>
          <p className="text-sm text-muted">Companies see your name on projects. Add your details before publishing.</p>
          <Link href="/portal/client/profile" className="text-sm font-semibold text-accent underline-offset-4 hover:underline">Open client profile</Link>
        </Card>
      )}

      <section aria-label="Summary" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Projects" value={projects.length} sub={`${byStatus.get("published") ?? 0} published`} />
        <Stat label="Proposals received" value={data.data?.proposals ?? 0} sub="Across your published projects" />
        <Stat label="Awarded" value={awarded} sub={`${completed} completed`} />
        <Stat label="Drafts" value={byStatus.get("draft") ?? 0} sub="Not visible to companies" />
      </section>

      <section aria-labelledby="recent-projects" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="recent-projects" className="text-sm font-semibold">Your projects</h2>
          <Link href="/portal/client/projects" className="text-sm font-semibold text-accent underline-offset-4 hover:underline">All projects</Link>
        </div>
        {projects.length === 0 ? (
          <EmptyState>You have no projects yet. Create one to start receiving proposals from verified companies.</EmptyState>
        ) : (
          <ul className="divide-y divide-line rounded-2xl border border-line bg-panel">
            {projects.slice(0, 6).map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <Link href={`/portal/client/projects/${p.id}`} className="font-medium underline-offset-4 hover:underline">{p.title}</Link>
                <ProjectStatusBadge status={p.status} />
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="activity" className="space-y-3">
        <h2 id="activity" className="text-sm font-semibold">Recent activity</h2>
        {(data.data?.messages ?? []).length === 0 ? (
          <EmptyState>No messages or clarification requests yet.</EmptyState>
        ) : (
          <ul className="space-y-2">
            {(data.data?.messages ?? []).map((m) => (
              <li key={m.id} className="rounded-lg border border-line bg-panel px-4 py-2 text-sm">
                <div className="text-xs text-muted">{titleOf.get(m.project_id) ?? "Project"} · {fmtDateTime(m.created_at)} · {m.kind.replace(/_/g, " ")}</div>
                <p className="line-clamp-2">{m.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-muted">Statuses: {Object.entries(PROJECT_STATUS_LABEL).filter(([k]) => byStatus.has(k as ProjectStatus)).map(([k, v]) => `${v} ${byStatus.get(k as ProjectStatus)}`).join(" · ") || "No projects yet"}</p>
    </div>
  );
}

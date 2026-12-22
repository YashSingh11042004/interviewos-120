"use client";
import Link from "next/link";
import { useMemo } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { CompanyVerification } from "@/components/portal/hr/CompanyVerification";
import { Badge, EmptyState, ErrorAlert, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Card, H, Stat } from "@/components/ui";
import { getCompany, listCompanyOpenings, listIncentives, listPipeline, type PipelineRow } from "@/lib/hiring/api";
import { STAGE_LABEL, formatINR, incentiveTotals } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import type { JobOpening, Stage } from "@/lib/hiring/types";

const CLOSED_STAGES: Stage[] = ["joined", "rejected", "withdrawn"];

export default function HrDashboardPage() {
  return (
    <RoleGate allow={["hr"]}>
      <HrDashboard />
    </RoleGate>
  );
}

function HrDashboard() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const userId = s.userId;
  const isOwner = s.membership?.role === "owner";

  const dash = useAsync(
    async () => {
      if (!companyId || !userId) return null;
      const [company, openings, incentives] = await Promise.all([getCompany(companyId), listCompanyOpenings(companyId), listIncentives()]);
      const pipelines = await Promise.all(openings.map((o) => listPipeline(o.id)));
      return {
        company,
        openings,
        pipeline: pipelines.flat(),
        myIncentives: incentives.filter((i) => i.referrer_id === userId),
      };
    },
    [companyId, userId],
  );

  const metrics = useMemo(() => {
    const d = dash.data;
    if (!d || !userId) return null;
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);
    const active = d.pipeline.filter((r: PipelineRow) => !CLOSED_STAGES.includes(r.stage));
    const nominatedThisMonth = d.pipeline.filter(
      (r: PipelineRow) => r.source === "nominated" && r.referrer_id === userId && new Date(r.created_at) >= monthStart,
    ).length;
    const openRoles = d.openings.filter((o: JobOpening) => o.status === "open").length;
    const recent = [...d.pipeline].sort((a, b) => Date.parse(b.stage_changed_at) - Date.parse(a.stage_changed_at)).slice(0, 6);
    return {
      openRoles,
      active: active.length,
      nominatedThisMonth,
      bonus: incentiveTotals(d.myIncentives),
      recent,
      openingTitle: new Map(d.openings.map((o) => [o.id, o.title] as const)),
    };
  }, [dash.data, userId]);

  if (!companyId || !userId) return null;

  const verification = dash.data?.company?.verification;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{dash.data?.company?.name ?? "Recruiter dashboard"}</h1>
          <p className="text-sm text-muted">
            {isOwner ? "You are the company owner." : "You are a recruiter."} Overview of your roles, pipeline and referral bonuses.
          </p>
        </div>
      </div>

      {verification && <CompanyVerification status={verification} />}

      <ErrorAlert message={dash.error} />

      {dash.loading || !metrics ? (
        <p className="text-sm text-muted">Loading dashboard…</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Open roles" value={metrics.openRoles} sub={`${dash.data?.openings.length ?? 0} in total, including drafts`} />
            <Stat label="Active pipeline" value={metrics.active} sub="Excludes joined, rejected and withdrawn" />
            <Stat label="Nominated this month" value={metrics.nominatedThisMonth} sub="By you" />
            <Stat label="Referral bonus earned" value={formatINR(metrics.bonus.paid)} sub={`Expected ${formatINR(metrics.bonus.pending + metrics.bonus.payable + metrics.bonus.approved)}`} />
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section className={sectionCls} aria-labelledby="recent-heading">
              <h2 id="recent-heading" className="mb-3 text-sm font-semibold">Recent movement</h2>
              {metrics.recent.length === 0 ? (
                <EmptyState>No candidates yet. Candidates appear here when they apply or when you nominate them.</EmptyState>
              ) : (
                <ul className="divide-y divide-line">
                  {metrics.recent.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div className="min-w-0">
                        <span className="font-medium">{r.candidate_name || "Candidate"}</span>
                        <span className="text-xs text-muted"> · {metrics.openingTitle.get(r.opening_id) ?? "Role"}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone="accent">{STAGE_LABEL[r.stage]}</Badge>
                        <span className="text-xs text-muted">{fmtDateTime(r.stage_changed_at)}</span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <Card className="space-y-2">
              <H>Quick links</H>
              <nav aria-label="Quick links" className="grid gap-2 text-sm">
                <QuickLink href="/portal/hr/openings" label="Manage openings" hint="Create, publish and pause roles" />
                <QuickLink href="/portal/hr/talent" label="Talent pool" hint="Nominate discoverable candidates" />
                <QuickLink href="/portal/hr/incentives" label="Referral bonus" hint="Track bonuses you earned" />
                <QuickLink href="/portal/hr/company" label="Company profile" hint="Details, invite code and team" />
                <QuickLink href="/portal/hr/onboarding" label="Onboarding" hint="Checklist templates and cases" />
              </nav>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function QuickLink({ href, label, hint }: { href: string; label: string; hint: string }) {
  return (
    <Link href={href} className="rounded-lg border border-line px-3 py-2 hover:bg-panel2">
      <span className="block font-medium">{label}</span>
      <span className="block text-xs text-muted">{hint}</span>
    </Link>
  );
}

"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, H } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { CompletenessCard } from "@/components/portal/candidate/CompletenessCard";
import { formatDateTime, INTERVIEW_MODE_LABEL } from "@/components/portal/candidate/labels";
import {
  getCandidateProfile,
  listMyApplications,
  listMyInterviews,
  listMyOnboardingCases,
  type ApplicationRow,
  type CaseRow,
} from "@/lib/hiring/api";
import { STAGE_LABEL } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import { STAGES, type CandidateProfile, type MyInterview, type Stage } from "@/lib/hiring/types";

interface DashboardData {
  profile: CandidateProfile | null;
  apps: ApplicationRow[];
  upcoming: MyInterview[];
  cases: CaseRow[];
}

async function fetchDashboard(userId: string): Promise<DashboardData> {
  const now = Date.now();
  const [profile, apps, interviews, cases] = await Promise.all([
    getCandidateProfile(userId),
    listMyApplications(userId),
    listMyInterviews(),
    listMyOnboardingCases(userId),
  ]);
  return {
    profile,
    apps,
    upcoming: interviews.filter((i) => i.status === "scheduled" && Date.parse(i.scheduled_at) >= now),
    cases: cases.filter((c) => c.status === "active"),
  };
}

export default function CandidateDashboardPage() {
  return (
    <RoleGate allow={["candidate"]}>
      <Dashboard />
    </RoleGate>
  );
}

function Dashboard() {
  const s = usePortalSession();
  const userId = s.userId;
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchDashboard(userId)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const counts = new Map<Stage, number>();
  data?.apps.forEach((a) => counts.set(a.stage, (counts.get(a.stage) ?? 0) + 1));
  const name = s.profile?.full_name?.trim();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Welcome{name ? `, ${name}` : ""}</h1>
          <p className="text-sm text-muted">Your applications, interviews and onboarding in one place.</p>
        </div>
        <Link
          href="/portal/candidate/openings"
          className="rounded-lg bg-accent px-4 py-2 text-[13px] font-semibold text-white shadow-sm hover:brightness-105"
        >
          Browse open roles
        </Link>
      </div>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {!data && !error && <p className="text-sm text-muted">Loading…</p>}

      {data && (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <CompletenessCard profile={data.profile} />

            <Card>
              <H>Applications by stage</H>
              {data.apps.length === 0 ? (
                <p className="text-sm text-muted">No applications yet. Browse open roles to get started.</p>
              ) : (
                <>
                  <p className="mb-3 text-2xl font-semibold tabular-nums">{data.apps.length}<span className="ml-2 text-sm font-normal text-muted">total</span></p>
                  <dl className="grid grid-cols-2 gap-2">
                    {STAGES.map((st) => (
                      <div key={st} className="rounded-lg border border-line px-3 py-2">
                        <dt className="text-[11px] text-muted">{STAGE_LABEL[st]}</dt>
                        <dd className="text-lg font-semibold tabular-nums">{counts.get(st) ?? 0}</dd>
                      </div>
                    ))}
                  </dl>
                </>
              )}
              <Link href="/portal/candidate/applications" className="mt-3 inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline">
                View applications
              </Link>
            </Card>

            <Card>
              <H>Upcoming interviews</H>
              {data.upcoming.length === 0 ? (
                <p className="text-sm text-muted">No interviews scheduled.</p>
              ) : (
                <ul className="space-y-3">
                  {data.upcoming.map((i) => (
                    <li key={i.interview_id} className="text-sm">
                      <div className="font-semibold">{i.opening_title}</div>
                      <div className="text-xs text-muted">
                        {i.company_name} · {INTERVIEW_MODE_LABEL[i.mode]}
                      </div>
                      <div className="font-mono text-[11px] text-muted">{formatDateTime(i.scheduled_at)}</div>
                      {i.meeting_url && (
                        <a href={i.meeting_url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-accent underline-offset-4 hover:underline">
                          Join meeting (opens in a new tab)
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card>
            <H>Active onboarding</H>
            {data.cases.length === 0 ? (
              <p className="text-sm text-muted">Nothing to complete right now. Once you are selected, your onboarding checklist appears here.</p>
            ) : (
              <ul className="divide-y divide-line">
                {data.cases.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
                    <div>
                      <div className="text-sm font-semibold">{c.opening_title ?? "Role"}</div>
                      <div className="text-xs text-muted">
                        {c.company_name ?? "Company"}
                        {c.target_join_date ? ` · Target join date ${c.target_join_date}` : ""}
                      </div>
                    </div>
                    <Link href="/portal/candidate/onboarding" className="text-sm font-semibold text-accent underline-offset-4 hover:underline">
                      Open checklist
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

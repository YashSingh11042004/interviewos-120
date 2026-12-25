"use client";
import Link from "next/link";
import { useMemo } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card, H, Stat } from "@/components/ui";
import { formatINR } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import { getFreelanceProfile, getRecruiterRating, listMyBonuses, listMySubmissions, listPublishedRequirements, listRecruiterCandidates, listSubmissionEvents, type SubmissionEventRow } from "@/lib/marketplace/api";
import { STAGE_LABEL, RECRUITER_STAGES, type RecruiterStage } from "@/lib/marketplace/domain";

export default function RecruiterDashboardPage() {
  return (
    <RoleGate allow={["freelance"]}>
      <Dashboard />
    </RoleGate>
  );
}

function Dashboard() {
  const s = usePortalSession();
  const uid = s.userId;

  const data = useAsync(async () => {
    if (!uid) return null;
    const [profile, candidates, requirements, submissions, bonuses, rating] = await Promise.all([
      getFreelanceProfile(uid),
      listRecruiterCandidates(uid),
      listPublishedRequirements(),
      listMySubmissions(uid),
      listMyBonuses(),
      getRecruiterRating(uid),
    ]);
    const latest = submissions.slice(0, 5);
    const events = await Promise.all(latest.map(async (sub) => ({ sub, events: await listSubmissionEvents(sub.id) })));
    return { profile, candidates, requirements, submissions, bonuses, rating, events };
  }, [uid]);

  const stageCounts = useMemo(() => {
    const counts = Object.fromEntries(RECRUITER_STAGES.map((st) => [st, 0])) as Record<RecruiterStage, number>;
    for (const sub of data.data?.submissions ?? []) counts[sub.stage] += 1;
    return counts;
  }, [data.data]);

  const bonusTotals = useMemo(() => {
    const sum = (statuses: string[]) => (data.data?.bonuses ?? []).filter((b) => statuses.includes(b.status)).reduce((a, b) => a + Number(b.amount_inr), 0);
    return { open: sum(["pending", "eligible"]), approved: sum(["approved"]), paid: sum(["paid"]) };
  }, [data.data]);

  if (data.loading) return <p className="text-sm text-muted">Loading your dashboard…</p>;
  if (data.error) return <ErrorAlert message={data.error} />;
  if (!data.data) return null;
  const { profile, candidates, requirements, rating } = data.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Recruiter dashboard</h1>
          <p className="text-sm text-muted">Your candidates, submissions and recruitment bonuses.</p>
        </div>
        <div className="flex items-center gap-2">
          {profile && <Badge tone={profile.verification === "verified" ? "good" : profile.verification === "rejected" ? "bad" : "warn"}>Verification: {profile.verification}</Badge>}
          <Link href="/portal/notifications" className="text-sm underline">Notifications</Link>
        </div>
      </div>

      {!profile && <Card><p className="text-sm text-muted">Your recruiter profile is not set up. Sign out and register again as a freelance recruiter.</p></Card>}
      {profile && profile.verification !== "verified" && (
        <Card className="space-y-1">
          <H>Verification needed</H>
          <p className="text-sm text-muted">You can build your talent pool now. You can submit candidates to requirements only after the platform verifies your account.</p>
        </Card>
      )}

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Summary">
        <Stat label="Candidates in your pool" value={candidates.length} />
        <Stat label="Open requirements" value={requirements.length} sub="Published, visible to you" />
        <Stat label="Successful placements" value={profile?.placements_count ?? 0} />
        <Stat label="Average rating" value={rating.avg_rating != null ? `${Number(rating.avg_rating).toFixed(1)} / 5` : "—"} sub={`${rating.review_count} review(s)`} />
        <Stat label="Bonuses open" value={formatINR(bonusTotals.open)} sub="Pending and eligible" />
        <Stat label="Bonuses approved" value={formatINR(bonusTotals.approved)} sub="Awaiting payment" />
        <Stat label="Bonuses paid" value={formatINR(bonusTotals.paid)} sub="Recorded by companies" />
        <Stat label="Submissions" value={data.data.submissions.length} />
      </section>

      <section className={sectionCls} aria-labelledby="stages-heading">
        <h2 id="stages-heading" className="mb-3 text-sm font-semibold">Submissions by stage</h2>
        <ul className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          {RECRUITER_STAGES.map((st) => (
            <li key={st} className="flex items-center justify-between rounded-lg border border-line px-3 py-2">
              <span>{STAGE_LABEL[st]}</span>
              <span className="font-semibold tabular-nums">{stageCounts[st]}</span>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <Link href="/portal/recruiter/pipeline" className="underline">Open pipeline</Link>
          <Link href="/portal/recruiter/requirements" className="underline">Browse requirements</Link>
          <Link href="/portal/recruiter/talent" className="underline">Manage candidates</Link>
          <Link href="/portal/recruiter/bonuses" className="underline">Bonus earnings</Link>
        </div>
      </section>

      <section className={sectionCls} aria-labelledby="activity-heading">
        <h2 id="activity-heading" className="mb-3 text-sm font-semibold">Recent activity</h2>
        {data.data.events.length === 0 ? (
          <EmptyState>No submissions yet. Submit a consented candidate to a requirement to start your pipeline.</EmptyState>
        ) : (
          <ul className="space-y-3">
            {data.data.events.flatMap(({ sub, events }) =>
              events.slice(-2).map((ev) => (
                <li key={`${sub.id}-${ev.id}`} className="text-sm">
                  <Link href={`/portal/recruiter/pipeline/${sub.id}`} className="font-medium underline-offset-4 hover:underline">
                    {sub.hiring_requirements?.title ?? "Requirement"}
                  </Link>
                  <span className="text-muted"> · {describeEvent(ev)} · {fmtDateTime(ev.created_at)}</span>
                </li>
              )),
            )}
          </ul>
        )}
        <div className="mt-4"><Btn onClick={() => void data.reload()}>Refresh</Btn></div>
      </section>
    </div>
  );
}

function describeEvent(ev: SubmissionEventRow): string {
  if (ev.kind === "created") return "Submitted";
  if (ev.kind === "note") return `Note: ${ev.body ?? ""}`;
  return `${STAGE_LABEL[ev.from_stage ?? "submitted"] ?? ev.from_stage} → ${STAGE_LABEL[ev.to_stage ?? "submitted"] ?? ev.to_stage}`;
}

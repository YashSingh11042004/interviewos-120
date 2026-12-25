"use client";
import Link from "next/link";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, fmtDate, useAsync } from "@/components/portal/hr/shared";
import { usePortalSession } from "@/lib/hiring/session";
import { listMySubmissions } from "@/lib/marketplace/api";
import { STAGE_LABEL, type RecruiterStage } from "@/lib/marketplace/domain";

const TONE: Record<RecruiterStage, "good" | "warn" | "bad" | "accent" | "muted"> = {
  submitted: "muted", shortlisted: "accent", interview: "accent", selected: "warn", offer_accepted: "warn", joined: "good", rejected: "bad", withdrawn: "muted",
};

export default function PipelinePage() {
  return (
    <RoleGate allow={["freelance"]}>
      <PipelineInner />
    </RoleGate>
  );
}

function PipelineInner() {
  const s = usePortalSession();
  const list = useAsync(async () => (s.userId ? listMySubmissions(s.userId) : []), [s.userId]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Pipeline</h1>
        <p className="text-sm text-muted">Every candidate you have submitted, with the company&apos;s current stage.</p>
      </div>
      <ErrorAlert message={list.error} />
      {list.loading ? (
        <p className="text-sm text-muted">Loading pipeline…</p>
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState>No submissions yet. <Link href="/portal/recruiter/requirements" className="underline">Browse requirements</Link> to submit a consented candidate.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
          <table className="w-full min-w-[680px] text-left text-sm">
            <caption className="sr-only">Your submissions</caption>
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Candidate</th>
                <th scope="col" className="px-4 py-3 font-medium">Requirement</th>
                <th scope="col" className="px-4 py-3 font-medium">Company</th>
                <th scope="col" className="px-4 py-3 font-medium">Stage</th>
                <th scope="col" className="px-4 py-3 font-medium">Submitted</th>
                <th scope="col" className="px-4 py-3 font-medium">Last change</th>
              </tr>
            </thead>
            <tbody>
              {(list.data ?? []).map((row) => (
                <tr key={row.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3"><Link href={`/portal/recruiter/pipeline/${row.id}`} className="font-medium underline-offset-4 hover:underline">{row.recruiter_candidates?.full_name ?? "Candidate"}</Link></td>
                  <td className="px-4 py-3">{row.hiring_requirements?.title ?? "—"}</td>
                  <td className="px-4 py-3">{row.hiring_requirements?.companies?.name ?? "—"}</td>
                  <td className="px-4 py-3"><Badge tone={TONE[row.stage]}>{STAGE_LABEL[row.stage]}</Badge></td>
                  <td className="px-4 py-3 text-muted">{fmtDate(row.submitted_at)}</td>
                  <td className="px-4 py-3 text-muted">{fmtDate(row.stage_changed_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

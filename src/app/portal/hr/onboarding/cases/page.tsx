"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { CaseStatusChip } from "@/components/portal/onboarding/StatusChip";
import { CASE_STATUS_LABEL, formatDate } from "@/components/portal/onboarding/format";
import { listCompanyCases, type CaseRow } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";
import { CASE_STATUSES, type CaseStatus } from "@/lib/hiring/types";

export default function OnboardingCasesPage() {
  return (
    <RoleGate allow={["hr"]}>
      <CaseList />
    </RoleGate>
  );
}

type Filter = CaseStatus | "all";

function CaseList() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const [rows, setRows] = useState<CaseRow[] | null>(null);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!companyId) return;
    let alive = true;
    listCompanyCases(companyId)
      .then((data) => {
        if (alive) setRows(data);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [companyId]);

  const visible = rows?.filter((r) => filter === "all" || r.status === filter) ?? [];
  const filters: Filter[] = ["all", ...CASE_STATUSES];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Onboarding cases</h1>
          <p className="text-sm text-muted">One case per selected candidate. Review what they submit and approve or send it back.</p>
        </div>
        <Link href="/portal/hr/onboarding" className="rounded-lg border border-line px-3 py-2 text-[13px] font-semibold hover:bg-panel2">
          Edit templates
        </Link>
      </div>

      <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
        {filters.map((f) => {
          const count = f === "all" ? rows?.length ?? 0 : rows?.filter((r) => r.status === f).length ?? 0;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                filter === f ? "bg-accent text-white" : "border border-line bg-panel text-muted hover:bg-panel2"
              }`}
            >
              {f === "all" ? "All" : CASE_STATUS_LABEL[f]} ({count})
            </button>
          );
        })}
      </div>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {rows === null && !error && <p className="text-sm text-muted">Loading…</p>}

      {rows !== null && visible.length === 0 && (
        <Card>
          <p className="text-sm text-muted">
            {rows.length === 0
              ? "No onboarding cases yet. A case is created when you move a candidate to Selected."
              : "No cases match this filter."}
          </p>
        </Card>
      )}

      {visible.length > 0 && (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Candidate</th>
                <th scope="col" className="px-4 py-3 font-semibold">Opening</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">Created</th>
                <th scope="col" className="px-4 py-3">
                  <span className="sr-only">Open</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-medium">{c.candidate_name ?? "Unnamed candidate"}</td>
                  <td className="px-4 py-3 text-muted">{c.opening_title ?? "Untitled opening"}</td>
                  <td className="px-4 py-3"><CaseStatusChip status={c.status} /></td>
                  <td className="px-4 py-3 tabular-nums text-muted">{formatDate(c.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link href={`/portal/hr/onboarding/cases/${c.id}`} className="text-xs font-semibold text-accent underline">
                      Open<span className="sr-only"> onboarding case for {c.candidate_name ?? "candidate"}</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

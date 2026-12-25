"use client";
import { RoleGate } from "@/components/portal/PortalShell";
import { ErrorAlert, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { adminMarketplaceMetrics } from "@/lib/marketplace/api";

const ROWS: { key: string; label: string; money?: boolean }[] = [
  { key: "registered_recruiters", label: "Registered recruiters" },
  { key: "verified_recruiters", label: "Verified recruiters" },
  { key: "candidates", label: "Candidates" },
  { key: "companies", label: "Companies" },
  { key: "active_requirements", label: "Active hiring requirements" },
  { key: "successful_placements", label: "Successful placements" },
  { key: "project_listings", label: "Project listings" },
  { key: "total_proposals", label: "Total proposals" },
  { key: "awarded_projects", label: "Awarded projects" },
  { key: "completed_projects", label: "Completed projects" },
  { key: "project_value_inr_equivalent_sum", label: "Project value of accepted awards (in project currency)", money: true },
  { key: "pending_recruiter_bonuses", label: "Pending recruiter bonuses (count)" },
  { key: "pending_recruiter_bonus_amount", label: "Pending recruiter bonus amount (INR)", money: true },
  { key: "confirmed_recruiter_payouts", label: "Confirmed recruiter payouts (count)" },
  { key: "confirmed_recruiter_payout_amount", label: "Confirmed recruiter payouts (INR)", money: true },
  { key: "open_disputes", label: "Open disputes" },
];

export default function AdminMarketplacePage() {
  return (
    <RoleGate allow={["admin"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const metrics = useAsync(() => adminMarketplaceMetrics(), []);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Marketplace analytics</h1>
        <p className="text-sm text-muted">Every figure is a live database count or sum. Nothing is hard-coded.</p>
      </div>
      <ErrorAlert message={metrics.error} />
      {metrics.loading ? (
        <p className="text-sm text-muted">Loading metrics…</p>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ROWS.map((r) => (
            <div key={r.key} className={sectionCls}>
              <dt className="text-xs font-medium text-muted">{r.label}</dt>
              <dd className="mt-2 text-2xl font-semibold tabular-nums">
                {r.money ? Number(metrics.data?.[r.key] ?? 0).toLocaleString("en-IN") : Number(metrics.data?.[r.key] ?? 0)}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

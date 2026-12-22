"use client";
import { useMemo, useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { IncentiveTable } from "@/components/portal/hr/IncentiveTable";
import { ErrorAlert, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Stat } from "@/components/ui";
import { listIncentives, profileNames } from "@/lib/hiring/api";
import { formatINR, incentiveTotals } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";

export default function IncentivesPage() {
  return (
    <RoleGate allow={["hr"]}>
      <IncentivesInner />
    </RoleGate>
  );
}

function IncentivesInner() {
  const s = usePortalSession();
  const isOwner = s.membership?.role === "owner";
  const userId = s.userId;

  const ledger = useAsync(
    async () => {
      const rows = await listIncentives();
      const names = await profileNames(rows.map((r) => r.referrer_id));
      return { rows, names };
    },
    [],
  );

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Owners see every company row (RLS). Recruiters see the bonuses they earned as referrer.
  const visible = useMemo(() => {
    const rows = ledger.data?.rows ?? [];
    return isOwner ? rows : rows.filter((r) => r.referrer_id === userId);
  }, [ledger.data, isOwner, userId]);

  const totals = useMemo(() => incentiveTotals(visible), [visible]);

  if (!userId || !s.membership) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Referral bonus</h1>
        <p className="text-sm text-muted">
          {isOwner
            ? "Review and approve referral bonuses for your company, then record the payment reference once it is paid."
            : "Bonuses you earn by referring candidates. Your company owner approves and pays them."}
        </p>
      </div>

      <section className={`${sectionCls} text-sm`} aria-labelledby="lifecycle-heading">
        <h2 id="lifecycle-heading" className="mb-2 text-sm font-semibold">How a bonus moves</h2>
        <ol className="grid gap-2 sm:grid-cols-5">
          <li><span className="font-semibold">Pending</span><span className="block text-xs text-muted">Created when the candidate is selected.</span></li>
          <li><span className="font-semibold">Payable</span><span className="block text-xs text-muted">The candidate has joined.</span></li>
          <li><span className="font-semibold">Approved</span><span className="block text-xs text-muted">The owner approved the payout.</span></li>
          <li><span className="font-semibold">Paid</span><span className="block text-xs text-muted">The owner recorded the payment reference.</span></li>
          <li><span className="font-semibold">Void</span><span className="block text-xs text-muted">The candidate was rejected or withdrew.</span></li>
        </ol>
      </section>

      <ErrorAlert message={error ?? ledger.error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Pending" value={formatINR(totals.pending)} sub="Until the candidate joins" />
        <Stat label="Payable" value={formatINR(totals.payable)} sub="Waiting for approval" />
        <Stat label="Approved" value={formatINR(totals.approved)} sub="Waiting for payment" />
        <Stat label="Paid" value={formatINR(totals.paid)} sub="Settled" />
      </div>

      {ledger.loading ? (
        <p className="text-sm text-muted">Loading bonuses…</p>
      ) : (
        <IncentiveTable
          rows={visible}
          isOwner={isOwner}
          referrerNames={ledger.data?.names ?? new Map()}
          onError={setError}
          onChanged={() => {
            setError(null);
            setNotice("Bonus updated.");
            ledger.reload();
          }}
        />
      )}
    </div>
  );
}

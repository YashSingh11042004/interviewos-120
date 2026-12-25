"use client";
import { useMemo, useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, TextAreaField, errorMessage, fmtDate, fmtDateTime, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card, Stat } from "@/components/ui";
import { formatINR } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import { listBonusEvents, listMyBonuses, listMySubmissions, raiseBonusDispute, refreshDueBonuses, type BonusRow } from "@/lib/marketplace/api";
import { BONUS_LABEL, BONUS_STATUSES, canDisputeBonus, type BonusStatus } from "@/lib/marketplace/domain";

const TONE: Record<BonusStatus, "good" | "warn" | "bad" | "accent" | "muted"> = {
  pending: "muted", eligible: "accent", approved: "warn", paid: "good", disputed: "bad", void: "muted",
};

export default function BonusesPage() {
  return (
    <RoleGate allow={["freelance"]}>
      <BonusesInner />
    </RoleGate>
  );
}

function BonusesInner() {
  const s = usePortalSession();
  const data = useAsync(async () => {
    if (!s.userId) return { bonuses: [] as BonusRow[], titles: new Map<string, string>() };
    const [bonuses, subs] = await Promise.all([listMyBonuses(), listMySubmissions(s.userId)]);
    const titles = new Map(subs.map((x) => [x.id, `${x.hiring_requirements?.title ?? "Requirement"} · ${x.recruiter_candidates?.full_name ?? "Candidate"}`]));
    return { bonuses, titles };
  }, [s.userId]);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const totals = useMemo(() => {
    const t = Object.fromEntries(BONUS_STATUSES.map((st) => [st, 0])) as Record<BonusStatus, number>;
    for (const b of data.data?.bonuses ?? []) t[b.status as BonusStatus] += Number(b.amount_inr);
    return t;
  }, [data.data]);

  const refresh = async () => {
    setError(null);
    setBusy(true);
    try {
      const n = await refreshDueBonuses();
      setNotice(n > 0 ? `${n} bonus(es) became eligible after their retention period.` : "No bonuses changed. Nothing is due yet.");
      data.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (data.loading) return <p className="text-sm text-muted">Loading earnings…</p>;
  if (data.error) return <ErrorAlert message={data.error} />;
  const bonuses = data.data?.bonuses ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Bonus earnings</h1>
          <p className="text-sm text-muted">Recruitment bonuses per candidate. Companies record payments manually; this app does not move money.</p>
        </div>
        <Btn onClick={() => void refresh()} disabled={busy}>{busy ? "Checking…" : "Refresh due bonuses"}</Btn>
      </div>
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      <ErrorAlert message={error} />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-3" aria-label="Totals by status">
        <Stat label="Pending" value={formatINR(totals.pending)} />
        <Stat label="Eligible" value={formatINR(totals.eligible)} />
        <Stat label="Approved" value={formatINR(totals.approved)} />
        <Stat label="Paid" value={formatINR(totals.paid)} />
        <Stat label="Disputed" value={formatINR(totals.disputed)} />
        <Stat label="Void" value={formatINR(totals.void)} />
      </section>

      {bonuses.length === 0 ? (
        <EmptyState>No bonuses yet. A bonus is created when you submit a candidate.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Bonus list">
          {bonuses.map((b) => (
            <BonusCard key={b.id} bonus={b} title={data.data?.titles.get(b.recruiter_submission_id) ?? "Requirement"} />
          ))}
        </ul>
      )}
    </div>
  );
}

function BonusCard({ bonus, title }: { bonus: BonusRow; title: string }) {
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<{ id: number; to_status: string; from_status: string | null; note: string | null; created_at: string }[] | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const status = bonus.status as BonusStatus;

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && events === null) {
      try {
        setEvents(await listBonusEvents(bonus.id));
      } catch (e) {
        setError(errorMessage(e));
      }
    }
  };

  const dispute = async () => {
    setError(null);
    setMessage(null);
    if (reason.trim().length < 10) return setError("Describe the problem in at least 10 characters");
    setBusy(true);
    try {
      await raiseBonusDispute(bonus.id, reason.trim());
      setMessage("Dispute raised. An administrator will review it.");
      setReason("");
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li>
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="font-semibold">{title}</div>
            <div className="text-sm text-muted">
              {bonus.bonus_type === "percentage" && bonus.basis_ctc_lpa != null ? `Based on ${bonus.basis_ctc_lpa} LPA` : bonus.bonus_type === "fixed" ? "Fixed bonus" : "Awaiting offer amount"}
              {bonus.eligible_after && status === "pending" ? ` · eligible after ${fmtDate(bonus.eligible_after)}` : ""}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-base font-semibold tabular-nums">{formatINR(Number(bonus.amount_inr))}</span>
            <Badge tone={TONE[status]}>{BONUS_LABEL[status]}</Badge>
          </div>
        </div>
        {bonus.payout_reference && <p className="text-xs text-muted">Payment reference: {bonus.payout_reference} · {fmtDateTime(bonus.paid_at)}</p>}
        <div className="flex flex-wrap gap-2">
          <Btn variant="ghost" onClick={() => void toggle()} aria-expanded={open}>{open ? "Hide history" : "Show history"}</Btn>
        </div>
        {open && (
          <ol className="space-y-2 border-t border-line pt-3 text-sm" aria-label="Bonus history">
            {events === null ? <li className="text-muted">Loading history…</li> : events.length === 0 ? <li className="text-muted">No history yet.</li> : events.map((ev) => (
              <li key={ev.id}>
                <span className="font-medium">{ev.from_status ? `${ev.from_status} → ` : ""}{ev.to_status}</span>
                {ev.note && <span className="text-muted"> · {ev.note}</span>}
                <span className="text-xs text-muted"> · {fmtDateTime(ev.created_at)}</span>
              </li>
            ))}
          </ol>
        )}
        {canDisputeBonus(status) && (
          <div className="space-y-2 border-t border-line pt-3">
            <TextAreaField id={`dispute-${bonus.id}`} label="Raise a dispute" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} hint="Explain what is wrong (at least 10 characters). The bonus is frozen until an administrator resolves it." maxLength={2000} disabled={busy} />
            <Btn onClick={() => void dispute()} disabled={busy}>{busy ? "Submitting…" : "Raise dispute"}</Btn>
          </div>
        )}
        <ErrorAlert message={error} />
        {message && <p role="status" className="text-sm text-good">{message}</p>}
      </Card>
    </li>
  );
}

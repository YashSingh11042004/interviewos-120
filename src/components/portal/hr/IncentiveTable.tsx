"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { setIncentiveStatus, type IncentiveRow } from "@/lib/hiring/api";
import { STAGE_LABEL, canPayIncentive, formatINR, nextIncentiveStatus } from "@/lib/hiring/domain";
import type { IncentiveStatus } from "@/lib/hiring/types";
import { Badge, type BadgeTone, EmptyState, errorMessage, fmtDate, inputCls } from "./shared";

const TONE: Record<IncentiveStatus, BadgeTone> = { pending: "muted", payable: "warn", approved: "accent", paid: "good", void: "bad" };

interface Props {
  rows: IncentiveRow[];
  isOwner: boolean;
  referrerNames: Map<string, string | null>;
  onChanged: () => void;
  onError: (message: string | null) => void;
}

/** Ledger rows. Owners get approve / mark paid / void actions; recruiters get read-only rows. */
export function IncentiveTable({ rows, isOwner, referrerNames, onChanged, onError }: Props) {
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const run = async (id: string, status: Exclude<IncentiveStatus, "pending">, reference: string | null) => {
    onError(null);
    setBusyId(id);
    try {
      await setIncentiveStatus(id, status, reference);
      onChanged();
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  if (rows.length === 0) return <EmptyState>No referral bonuses yet. A bonus is created when a candidate you nominated is selected for a role that has a bonus.</EmptyState>;

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
      <table className="w-full min-w-[760px] text-left text-sm">
        <caption className="sr-only">Referral bonus ledger</caption>
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Candidate and role</th>
            {isOwner && <th scope="col" className="px-4 py-3 font-medium">Referrer</th>}
            <th scope="col" className="px-4 py-3 font-medium">Amount</th>
            <th scope="col" className="px-4 py-3 font-medium">Status</th>
            <th scope="col" className="px-4 py-3 font-medium">Payment</th>
            {isOwner && <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => {
            const busy = busyId === r.id;
            const ref = refs[r.id] ?? "";
            const canApprove = nextIncentiveStatus(r.status, "approve") !== null;
            const canPay = canPayIncentive(r.status, ref);
            const canVoid = nextIncentiveStatus(r.status, "void") !== null;
            const canEnterRef = nextIncentiveStatus(r.status, "pay") !== null;
            const who = r.candidate_name || "Candidate";
            return (
              <tr key={r.id} className="align-top">
                <td className="px-4 py-3">
                  <div className="font-medium">{who}</div>
                  <div className="text-xs text-muted">
                    {r.opening_title || "Role"}
                    {r.submission_stage ? ` · ${STAGE_LABEL[r.submission_stage]}` : ""}
                  </div>
                  <div className="text-[11px] text-muted">Created {fmtDate(r.created_at)}</div>
                </td>
                {isOwner && <td className="px-4 py-3 text-xs">{referrerNames.get(r.referrer_id) || "Unknown"}</td>}
                <td className="px-4 py-3 font-semibold tabular-nums">{formatINR(r.amount_inr)}</td>
                <td className="px-4 py-3"><Badge tone={TONE[r.status]}>{r.status}</Badge></td>
                <td className="px-4 py-3 text-xs text-muted">
                  {r.status === "paid" ? (
                    <>
                      <div className="text-fg">Ref: {r.payment_reference || "—"}</div>
                      <div>{fmtDate(r.paid_at)}</div>
                    </>
                  ) : r.status === "approved" ? "Awaiting payment" : r.status === "payable" ? "Awaiting approval" : r.status === "pending" ? "Awaiting join" : "—"}
                </td>
                {isOwner && (
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-end gap-2">
                      <div className="flex flex-wrap justify-end gap-2">
                        {canApprove && (
                          <Btn onClick={() => void run(r.id, "approved", null)} disabled={busy} aria-label={`Approve bonus for ${who}`}>Approve</Btn>
                        )}
                        {canVoid && (
                          <Btn
                            variant="ghost"
                            className="text-bad"
                            disabled={busy}
                            aria-label={`Void bonus for ${who}`}
                            onClick={() => {
                              if (window.confirm(`Void the ${formatINR(r.amount_inr)} bonus for ${who}? This cannot be undone.`)) void run(r.id, "void", null);
                            }}
                          >
                            Void
                          </Btn>
                        )}
                      </div>
                      {canEnterRef && (
                        <div className="flex w-full max-w-[260px] gap-2">
                          <input
                            className={inputCls}
                            aria-label={`Payment reference for ${who}`}
                            placeholder="Payment reference"
                            value={ref}
                            maxLength={120}
                            onChange={(e) => setRefs((m) => ({ ...m, [r.id]: e.target.value }))}
                          />
                          <Btn variant="primary" disabled={busy || !canPay} onClick={() => void run(r.id, "paid", ref)} aria-label={`Mark bonus for ${who} as paid`}>
                            Mark paid
                          </Btn>
                        </div>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { CandidatePanel } from "@/components/portal/hr/CandidatePanel";
import { PipelineBoard } from "@/components/portal/hr/PipelineBoard";
import { CompanyVerification } from "@/components/portal/hr/CompanyVerification";
import { ErrorAlert, EmptyState, errorMessage, useAsync } from "@/components/portal/hr/shared";
import { getOpening, listPipeline, moveSubmission, profileNames, type PipelineRow } from "@/lib/hiring/api";
import { PIPELINE_COLUMNS, STAGE_LABEL, formatINR, formatLPA } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import type { Stage } from "@/lib/hiring/types";

export default function OpeningDetailPage() {
  return (
    <RoleGate allow={["hr"]}>
      <OpeningBoard />
    </RoleGate>
  );
}

const CONFIRM: Partial<Record<Stage, string>> = {
  rejected: "Reject this candidate? They will be notified and any pending referral bonus is voided.",
  withdrawn: "Mark this application as withdrawn? Any pending referral bonus is voided.",
};

function OpeningBoard() {
  const { id } = useParams<{ id: string }>();
  const s = usePortalSession();

  const board = useAsync(
    async () => {
      const [opening, rows] = await Promise.all([getOpening(id), listPipeline(id)]);
      const referrers = await profileNames(rows.map((r) => r.referrer_id ?? "").filter(Boolean));
      return { opening, rows, referrers };
    },
    [id],
  );

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const move = async (row: PipelineRow, to: Stage) => {
    const message = CONFIRM[to];
    if (message && !window.confirm(message)) return;
    setError(null);
    setBusyId(row.id);
    try {
      await moveSubmission(row.id, to, "");
      board.reload();
    } catch (e) {
      // RPC messages (invalid transition, onboarding not complete, ...) are shown verbatim.
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const opening = board.data?.opening ?? null;
  const rows = board.data?.rows ?? [];
  const referrers = board.data?.referrers;
  const selected = rows.find((r) => r.id === selectedId) ?? null;

  if (board.loading) return <p className="text-sm text-muted">Loading pipeline…</p>;
  if (!opening) {
    return (
      <div className="space-y-3">
        <ErrorAlert message={board.error ?? "Opening not found."} />
        <Link href="/portal/hr/openings" className="text-sm underline">Back to openings</Link>
      </div>
    );
  }

  const counts = PIPELINE_COLUMNS.map((st) => ({ st, n: rows.filter((r) => r.stage === st).length }));

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Link href="/portal/hr/openings" className="text-xs text-muted hover:text-fg">← All openings</Link>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">{opening.title}</h1>
            <p className="text-sm text-muted">
              {opening.company?.name ?? "Your company"} · {opening.status} · {formatLPA(opening.salary_min_lpa, opening.salary_max_lpa)} ·{" "}
              {opening.referral_bonus_inr > 0 ? `Referral bonus ${formatINR(opening.referral_bonus_inr)}` : "No referral bonus"}
            </p>
          </div>
          <Link href="/portal/hr/openings" className="text-sm underline">Edit in openings</Link>
        </div>
        {opening.company && <CompanyVerification status={opening.company.verification} />}
      </div>

      <ul className="flex flex-wrap gap-2 text-xs" aria-label="Candidates per stage">
        {counts.map(({ st, n }) => (
          <li key={st} className="rounded-full border border-line bg-panel px-3 py-1">
            {STAGE_LABEL[st]} <span className="font-semibold tabular-nums">{n}</span>
          </li>
        ))}
      </ul>

      <p className="rounded-lg border border-line bg-panel2 px-3 py-2 text-xs text-muted">
        Selecting creates an onboarding checklist and, if this candidate was nominated by you and the role has a bonus, a pending referral bonus.
      </p>

      <ErrorAlert message={error ?? board.error} />

      {rows.length === 0 ? (
        <EmptyState>No candidates yet. Candidates appear here when they apply, or when you nominate them from the talent pool.</EmptyState>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <PipelineBoard rows={rows} selectedId={selectedId} busyId={busyId} onSelect={setSelectedId} onMove={(row, to) => void move(row, to)} />
          {selected ? (
            <CandidatePanel
              key={selected.id}
              row={selected}
              userId={s.userId}
              referrerName={selected.referrer_id ? referrers?.get(selected.referrer_id) ?? null : null}
            />
          ) : (
            <EmptyState>Select a candidate to see the timeline, notes and interviews.</EmptyState>
          )}
        </div>
      )}
    </div>
  );
}

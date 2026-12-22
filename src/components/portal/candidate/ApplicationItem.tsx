"use client";
import { useId, useState } from "react";
import { Btn, Card } from "@/components/ui";
import { listSubmissionEvents, moveSubmission, type ApplicationRow } from "@/lib/hiring/api";
import { allowedNextStages, STAGE_LABEL } from "@/lib/hiring/domain";
import type { Stage, SubmissionEvent } from "@/lib/hiring/types";
import { formatDate, formatDateTime } from "./labels";
import { StageProgress } from "./StageProgress";

const TONE: Record<Stage, string> = {
  submitted: "bg-accent/15 text-accent",
  screening: "bg-accent/15 text-accent",
  interview: "bg-accent/15 text-accent",
  selected: "bg-good/15 text-good",
  joined: "bg-good/15 text-good",
  rejected: "bg-bad/15 text-bad",
  withdrawn: "bg-panel2 text-muted",
};

function describeEvent(ev: SubmissionEvent): string {
  if (ev.kind === "created") return "Application submitted";
  const to = ev.to_stage ? STAGE_LABEL[ev.to_stage] : "Updated";
  return ev.from_stage ? `${STAGE_LABEL[ev.from_stage]} → ${to}` : `Moved to ${to}`;
}

export function ApplicationItem({ row, onChanged }: { row: ApplicationRow; onChanged: () => void }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [events, setEvents] = useState<SubmissionEvent[] | null>(null);
  const [eventsError, setEventsError] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const title = row.opening?.title ?? "Untitled role";
  const company = row.opening?.company?.name ?? "Company";
  const canWithdraw = allowedNextStages(row.stage, "candidate").includes("withdrawn");

  const loadEvents = async () => {
    try {
      const list = await listSubmissionEvents(row.id);
      setEvents(list.filter((e) => e.kind === "stage" || e.kind === "created"));
      setEventsError("");
    } catch (e) {
      setEventsError((e as Error).message);
    }
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && events === null) void loadEvents();
  };

  const withdraw = async () => {
    setBusy(true);
    setError("");
    try {
      await moveSubmission(row.id, "withdrawn", reason);
      setConfirming(false);
      setReason("");
      setEvents(null);
      if (open) void loadEvents();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-muted">
            {company} · {row.source === "nominated" ? "Nominated by a recruiter" : "You applied"} · Since {formatDate(row.created_at)}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${TONE[row.stage]}`}>{STAGE_LABEL[row.stage]}</span>
      </div>

      <StageProgress stage={row.stage} />

      <div className="flex flex-wrap gap-2">
        <Btn aria-expanded={open} aria-controls={panelId} onClick={toggle}>
          {open ? "Hide timeline" : "View timeline"}
        </Btn>
        {canWithdraw && !confirming && (
          <Btn onClick={() => setConfirming(true)} className="text-bad">
            Withdraw
          </Btn>
        )}
      </div>

      {confirming && (
        <div role="group" aria-label="Confirm withdrawal" className="space-y-3 rounded-xl border border-bad/40 p-3">
          <p className="text-sm">Withdraw from {title}? This cannot be undone and the recruiter will be notified.</p>
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Reason (optional)</span>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
              rows={2}
              className="w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-sm"
            />
          </label>
          {error && <p role="alert" className="text-sm text-bad">{error}</p>}
          <div className="flex flex-wrap gap-2">
            <Btn variant="primary" disabled={busy} onClick={() => void withdraw()}>
              {busy ? "Withdrawing…" : "Yes, withdraw"}
            </Btn>
            <Btn variant="ghost" disabled={busy} onClick={() => { setConfirming(false); setError(""); }}>
              Keep application
            </Btn>
          </div>
        </div>
      )}

      {open && (
        <div id={panelId} className="border-t border-line pt-3">
          {eventsError && <p role="alert" className="mb-2 text-sm text-bad">{eventsError}</p>}
          {events === null && !eventsError && <p className="text-sm text-muted">Loading timeline…</p>}
          {events !== null && events.length === 0 && <p className="text-sm text-muted">No updates yet.</p>}
          {events !== null && events.length > 0 && (
            <ol className="space-y-2">
              {events.map((ev) => (
                <li key={ev.id} className="text-sm">
                  <span className="mr-2 font-mono text-[11px] text-muted">{formatDateTime(ev.created_at)}</span>
                  <span>{describeEvent(ev)}</span>
                  {ev.body && <p className="mt-0.5 text-xs text-muted">{ev.body}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </Card>
  );
}

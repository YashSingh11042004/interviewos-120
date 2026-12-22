"use client";
import clsx from "clsx";
import type { PipelineRow } from "@/lib/hiring/api";
import { PIPELINE_COLUMNS, STAGE_LABEL, allowedNextStages } from "@/lib/hiring/domain";
import type { Stage } from "@/lib/hiring/types";
import { Badge, fmtDate } from "./shared";

const CLOSED: Stage[] = ["rejected", "withdrawn"];
const DESTRUCTIVE: Stage[] = ["rejected", "withdrawn"];

interface Props {
  rows: PipelineRow[];
  selectedId: string | null;
  busyId: string | null;
  onSelect: (id: string) => void;
  onMove: (row: PipelineRow, to: Stage) => void;
}

/** Kanban board for one opening. Columns scroll horizontally on small screens. */
export function PipelineBoard({ rows, selectedId, busyId, onSelect, onMove }: Props) {
  return (
    <div className="space-y-4">
      <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2" role="region" aria-label="Pipeline board" tabIndex={0}>
        {PIPELINE_COLUMNS.map((stage) => {
          const items = rows.filter((r) => r.stage === stage);
          return (
            <section key={stage} aria-labelledby={`col-${stage}`} className="flex w-64 shrink-0 flex-col rounded-2xl border border-line bg-panel2/60 p-3">
              <h3 id={`col-${stage}`} className="mb-2 flex items-center justify-between text-xs font-semibold">
                <span>{STAGE_LABEL[stage]}</span>
                <span className="tabular-nums text-muted" aria-label={`${items.length} candidates`}>{items.length}</span>
              </h3>
              <ul className="space-y-2">
                {items.map((row) => (
                  <BoardCard key={row.id} row={row} selected={row.id === selectedId} busy={busyId === row.id} onSelect={onSelect} onMove={onMove} />
                ))}
              </ul>
              {items.length === 0 && <p className="text-xs text-muted">No candidates here.</p>}
            </section>
          );
        })}
      </div>

      <div className="space-y-2">
        {CLOSED.map((stage) => {
          const items = rows.filter((r) => r.stage === stage);
          return (
            <details key={stage} className="rounded-2xl border border-line bg-panel">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium">
                {STAGE_LABEL[stage]} <span className="text-muted">({items.length})</span>
              </summary>
              {items.length === 0 ? (
                <p className="px-4 pb-3 text-xs text-muted">None.</p>
              ) : (
                <ul className="divide-y divide-line border-t border-line">
                  {items.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => onSelect(row.id)}
                        aria-pressed={row.id === selectedId}
                        className={clsx("flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left text-sm hover:bg-panel2", row.id === selectedId && "bg-accent/10")}
                      >
                        <span className="font-medium">{row.candidate_name || "Unnamed candidate"}</span>
                        <span className="text-xs text-muted">
                          {row.source === "nominated" ? "Nominated" : "Applied"} · {fmtDate(row.stage_changed_at)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </details>
          );
        })}
      </div>
    </div>
  );
}

function BoardCard({
  row,
  selected,
  busy,
  onSelect,
  onMove,
}: {
  row: PipelineRow;
  selected: boolean;
  busy: boolean;
  onSelect: (id: string) => void;
  onMove: (row: PipelineRow, to: Stage) => void;
}) {
  const name = row.candidate_name || "Unnamed candidate";
  const next = allowedNextStages(row.stage, "recruiter");
  const skills = row.candidate?.skills ?? [];

  return (
    <li className={clsx("space-y-2 rounded-xl border bg-panel p-3", selected ? "border-accent ring-1 ring-accent/40" : "border-line")}>
      <button type="button" onClick={() => onSelect(row.id)} aria-pressed={selected} className="block w-full text-left">
        <span className="block truncate text-sm font-semibold">{name}</span>
        <span className="block truncate text-xs text-muted">{row.candidate?.headline || "No headline"}</span>
      </button>

      <div className="flex flex-wrap gap-1.5">
        <Badge tone={row.source === "nominated" ? "accent" : "muted"}>{row.source === "nominated" ? "Nominated" : "Applied"}</Badge>
        {row.match_score != null && <Badge tone={row.match_score >= 70 ? "good" : row.match_score >= 40 ? "warn" : "muted"}>{row.match_score}% match</Badge>}
      </div>

      {skills.length > 0 && (
        <p className="truncate text-[11px] text-muted" title={skills.join(", ")}>
          {skills.slice(0, 4).join(", ")}
          {skills.length > 4 ? ` +${skills.length - 4}` : ""}
        </p>
      )}
      <p className="text-[11px] text-muted">Since {fmtDate(row.stage_changed_at)}</p>

      {next.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {next.map((to) => (
            <button
              key={to}
              type="button"
              disabled={busy}
              onClick={() => onMove(row, to)}
              aria-label={`Move ${name} to ${STAGE_LABEL[to]}`}
              className={clsx(
                "rounded-md border border-line px-2 py-1 text-[11px] font-semibold hover:bg-panel2 disabled:cursor-not-allowed disabled:opacity-40",
                DESTRUCTIVE.includes(to) ? "text-bad" : "text-accent",
              )}
            >
              {busy ? "…" : `→ ${STAGE_LABEL[to]}`}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

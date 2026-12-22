"use client";
import Link from "next/link";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { deleteDraftOpening, setOpeningStatus } from "@/lib/hiring/api";
import { formatINR, formatLPA } from "@/lib/hiring/domain";
import type { JobOpening, OpeningStatus } from "@/lib/hiring/types";
import { Badge, type BadgeTone, EmptyState, errorMessage, fmtDate, sectionCls } from "./shared";

const STATUS_TONE: Record<OpeningStatus, BadgeTone> = { draft: "muted", open: "good", paused: "warn", closed: "bad" };
const STATUS_OPTIONS: OpeningStatus[] = ["draft", "open", "paused", "closed"];
const WORK_MODE_LABEL = { onsite: "On site", hybrid: "Hybrid", remote: "Remote" } as const;

interface Props {
  openings: JobOpening[];
  onEdit: (o: JobOpening) => void;
  onChanged: () => void;
  onError: (message: string | null) => void;
}

export function OpeningsTable({ openings, onEdit, onChanged, onError }: Props) {
  const [busyId, setBusyId] = useState<string | null>(null);

  const changeStatus = async (o: JobOpening, status: OpeningStatus) => {
    if (status === o.status) return;
    onError(null);
    setBusyId(o.id);
    try {
      await setOpeningStatus(o.id, status);
      onChanged();
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (o: JobOpening) => {
    if (!window.confirm(`Delete the draft "${o.title}"? This cannot be undone.`)) return;
    onError(null);
    setBusyId(o.id);
    try {
      await deleteDraftOpening(o.id);
      onChanged();
    } catch (e) {
      onError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  if (openings.length === 0) {
    return (
      <section className={sectionCls}>
        <EmptyState>No openings yet. Create your first role to start receiving candidates.</EmptyState>
      </section>
    );
  }

  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
      <table className="w-full min-w-[720px] text-left text-sm">
        <caption className="sr-only">Job openings for your company</caption>
        <thead className="border-b border-line text-xs text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">Role</th>
            <th scope="col" className="px-4 py-3 font-medium">Status</th>
            <th scope="col" className="px-4 py-3 font-medium">Referral bonus</th>
            <th scope="col" className="px-4 py-3 font-medium">Salary / work</th>
            <th scope="col" className="px-4 py-3 font-medium">Created</th>
            <th scope="col" className="px-4 py-3 font-medium"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {openings.map((o) => {
            const busy = busyId === o.id;
            return (
              <tr key={o.id} className="align-top">
                <td className="px-4 py-3">
                  <Link href={`/portal/hr/openings/${o.id}`} className="font-semibold hover:underline">{o.title}</Link>
                  <div className="text-xs text-muted">
                    {o.location || "Location not set"} · {o.openings_count} {o.openings_count === 1 ? "opening" : "openings"}
                  </div>
                  {o.skills.length > 0 && <div className="mt-1 text-xs text-muted">{o.skills.slice(0, 6).join(", ")}</div>}
                </td>
                <td className="px-4 py-3">
                  <label className="sr-only" htmlFor={`status-${o.id}`}>Status for {o.title}</label>
                  <div className="flex items-center gap-2">
                    <Badge tone={STATUS_TONE[o.status]}>{o.status}</Badge>
                    <select
                      id={`status-${o.id}`}
                      className="rounded-lg border border-line bg-panel px-2 py-1 text-xs disabled:opacity-60"
                      value={o.status}
                      disabled={busy}
                      onChange={(e) => void changeStatus(o, e.target.value as OpeningStatus)}
                    >
                      {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>
                </td>
                <td className="px-4 py-3 tabular-nums">{o.referral_bonus_inr > 0 ? formatINR(o.referral_bonus_inr) : <span className="text-muted">None</span>}</td>
                <td className="px-4 py-3 text-xs text-muted">
                  <div>{formatLPA(o.salary_min_lpa, o.salary_max_lpa)}</div>
                  <div>{WORK_MODE_LABEL[o.work_mode]}</div>
                </td>
                <td className="px-4 py-3 text-xs text-muted">{fmtDate(o.created_at)}</td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    <Btn variant="ghost" onClick={() => onEdit(o)} disabled={busy} aria-label={`Edit ${o.title}`}>Edit</Btn>
                    {o.status === "draft" && (
                      <Btn variant="ghost" onClick={() => void remove(o)} disabled={busy} aria-label={`Delete draft ${o.title}`} className="text-bad">
                        Delete
                      </Btn>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

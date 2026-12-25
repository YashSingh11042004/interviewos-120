"use client";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, TextAreaField, errorMessage, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn } from "@/components/ui";
import { adminListDisputes, adminResolveDispute } from "@/lib/marketplace/api";

type Outcome = "restore" | "void" | "cancel";

export default function AdminDisputesPage() {
  return (
    <RoleGate allow={["admin"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const [status, setStatus] = useState<"open" | "resolved">("open");
  const list = useAsync(() => adminListDisputes(status), [status]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome>("restore");
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const resolve = async (id: string) => {
    if (resolution.trim().length < 10) {
      setError("Write the resolution (at least 10 characters) so the parties know the outcome.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await adminResolveDispute(id, outcome, resolution.trim());
      setNotice("Dispute resolved.");
      setActiveId(null);
      setResolution("");
      list.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Disputes</h1>
        <p className="text-sm text-muted">Bonus and project disputes. Restoring returns the record to the status it had before the dispute.</p>
      </div>
      <div role="group" aria-label="Dispute status" className="flex gap-1.5">
        {(["open", "resolved"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${status === s ? "bg-accent/15 text-fg ring-1 ring-accent/30" : "text-muted hover:bg-panel2"}`}>
            {s === "open" ? "Open" : "Resolved"}
          </button>
        ))}
      </div>
      <ErrorAlert message={error ?? list.error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      {list.loading ? <p className="text-sm text-muted">Loading disputes…</p> : (list.data ?? []).length === 0 ? (
        <EmptyState>No {status} disputes.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Disputes">
          {(list.data ?? []).map((d) => (
            <li key={d.id} className={`${sectionCls} space-y-3`}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">{d.subject_type}</Badge>
                <Badge tone="muted">Before dispute: {d.prior_status}</Badge>
                <span className="text-xs text-muted">{fmtDateTime(d.created_at)}</span>
              </div>
              <p className="text-sm">{d.reason}</p>
              {d.status === "open" && activeId !== d.id && (
                <Btn onClick={() => { setActiveId(d.id); setOutcome("restore"); setError(null); }}>Resolve</Btn>
              )}
              {activeId === d.id && (
                <div className="space-y-3 rounded-xl border border-line p-3">
                  <label className="block text-sm">
                    Outcome
                    <select className="mt-1 block w-full rounded-lg border border-line bg-panel p-2 text-sm" value={outcome}
                      onChange={(e) => setOutcome(e.target.value as Outcome)}>
                      <option value="restore">Restore previous status</option>
                      {d.subject_type === "bonus" && <option value="void">Void the bonus</option>}
                      {d.subject_type === "project" && <option value="cancel">Cancel the project and any offer</option>}
                    </select>
                  </label>
                  <TextAreaField id={`res-${d.id}`} label="Resolution note" rows={3} value={resolution} maxLength={2000}
                    onChange={(e) => setResolution(e.target.value)} hint="Shown to both parties in the audit trail." />
                  <div className="flex gap-2">
                    <Btn variant="primary" disabled={busy} onClick={() => void resolve(d.id)}>{busy ? "Saving…" : "Confirm resolution"}</Btn>
                    <Btn variant="ghost" disabled={busy} onClick={() => setActiveId(null)}>Cancel</Btn>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, errorMessage, fmtDate, sectionCls, useAsync, type BadgeTone } from "@/components/portal/hr/shared";
import { Btn } from "@/components/ui";
import { adminListRecruiters, adminSetRecruiterVerification } from "@/lib/marketplace/api";

const FILTERS = ["pending", "verified", "rejected", "all"] as const;
const TONE: Record<string, BadgeTone> = { pending: "warn", verified: "good", rejected: "bad" };

export default function AdminRecruitersPage() {
  return (
    <RoleGate allow={["admin"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("pending");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const list = useAsync(() => adminListRecruiters(filter === "all" ? undefined : filter), [filter]);

  const set = async (userId: string, status: "verified" | "rejected" | "pending") => {
    if (status === "rejected" && !window.confirm("Reject this recruiter? They will not be able to submit candidates.")) return;
    setBusyId(userId);
    setError(null);
    setNotice(null);
    try {
      await adminSetRecruiterVerification(userId, status);
      setNotice(`Recruiter marked ${status}.`);
      list.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Freelance recruiters</h1>
        <p className="text-sm text-muted">Verify recruiters before they can submit candidates to company requirements.</p>
      </div>
      <div role="group" aria-label="Filter by verification" className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${filter === f ? "bg-accent/15 text-fg ring-1 ring-accent/30" : "text-muted hover:bg-panel2"}`}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>
      <ErrorAlert message={error ?? list.error} />
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      {list.loading ? (
        <p className="text-sm text-muted">Loading recruiters…</p>
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState>No recruiters in this view.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Recruiters">
          {(list.data ?? []).map((r) => (
            <li key={r.user_id} className={`${sectionCls} flex flex-wrap items-center justify-between gap-3`}>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{r.headline || "No headline"}</span>
                  <Badge tone={TONE[r.verification] ?? "muted"}>{r.verification}</Badge>
                </div>
                <p className="text-xs text-muted">
                  Joined {fmtDate(r.created_at)} · {r.placements_count} placements
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {r.verification !== "verified" && (
                  <Btn variant="primary" disabled={busyId === r.user_id} onClick={() => void set(r.user_id, "verified")}>Verify</Btn>
                )}
                {r.verification !== "rejected" && (
                  <Btn disabled={busyId === r.user_id} onClick={() => void set(r.user_id, "rejected")}>Reject</Btn>
                )}
                {r.verification !== "pending" && (
                  <Btn variant="ghost" disabled={busyId === r.user_id} onClick={() => void set(r.user_id, "pending")}>Reset to pending</Btn>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

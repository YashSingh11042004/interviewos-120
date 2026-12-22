"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { formatDate } from "@/components/portal/onboarding/format";
import { adminListCompanies, adminSetVerification } from "@/lib/hiring/api";
import { dangerBtnCls, smallBtnCls } from "@/components/portal/onboarding/classes";
import type { Company, Verification } from "@/lib/hiring/types";

export default function AdminVerificationPage() {
  return (
    <RoleGate allow={["admin"]}>
      <Queue />
    </RoleGate>
  );
}

type CompanyRow = Company & { member_count: number };
type Tab = Verification | "all";

const TABS: Tab[] = ["pending", "verified", "rejected", "all"];

const TAB_LABEL: Record<Tab, string> = { pending: "Pending", verified: "Verified", rejected: "Rejected", all: "All" };

const STATUS_TONE: Record<Verification, string> = {
  pending: "bg-panel2 text-warn",
  verified: "bg-good/15 text-good",
  rejected: "bg-bad/15 text-bad",
};

function Queue() {
  const [rows, setRows] = useState<CompanyRow[] | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    adminListCompanies()
      .then((data) => {
        if (alive) setRows(data);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, []);

  async function reload() {
    try {
      setRows(await adminListCompanies());
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function setStatus(c: CompanyRow, status: Verification) {
    if (status === "rejected" && !window.confirm(`Reject ${c.name}? Its open roles will stay hidden from candidates.`)) return;
    setBusyId(c.id);
    setError("");
    try {
      await adminSetVerification(c.id, status);
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  if (!rows) {
    return error ? <p role="alert" className="text-sm text-bad">{error}</p> : <p className="text-sm text-muted">Loading…</p>;
  }

  const countFor = (t: Tab) => (t === "all" ? rows.length : rows.filter((r) => r.verification === t).length);
  const visible = tab === "all" ? rows : rows.filter((r) => r.verification === tab);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Company verification</h1>
        <p className="text-sm text-muted">Only verified companies can publish open roles and are visible to candidates.</p>
      </div>

      <div role="group" aria-label="Filter by verification status" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
              tab === t ? "bg-accent text-white" : "border border-line bg-panel text-muted hover:bg-panel2"
            }`}
          >
            {TAB_LABEL[t]} ({countFor(t)})
          </button>
        ))}
      </div>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {visible.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">Nothing here.</p>
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line text-xs text-muted">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">Company</th>
                <th scope="col" className="px-4 py-3 font-semibold">Website</th>
                <th scope="col" className="px-4 py-3 font-semibold">Location</th>
                <th scope="col" className="px-4 py-3 font-semibold">Created</th>
                <th scope="col" className="px-4 py-3 font-semibold">Members</th>
                <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                <th scope="col" className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visible.map((c) => {
                const busy = busyId === c.id;
                return (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-medium">{c.name}</td>
                    <td className="px-4 py-3">
                      {c.website ? (
                        <a href={c.website} target="_blank" rel="noopener noreferrer" className="break-all text-xs text-accent underline">
                          {c.website}
                        </a>
                      ) : (
                        <span className="text-xs text-muted">None</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted">{c.location ?? "None"}</td>
                    <td className="px-4 py-3 tabular-nums text-muted">{formatDate(c.created_at)}</td>
                    <td className="px-4 py-3 tabular-nums">{c.member_count}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_TONE[c.verification]}`}>
                        {c.verification}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {c.verification !== "verified" && (
                          <button type="button" className={smallBtnCls} disabled={busy} onClick={() => void setStatus(c, "verified")}>
                            Verify {c.name}
                          </button>
                        )}
                        {c.verification !== "rejected" && (
                          <button type="button" className={dangerBtnCls} disabled={busy} onClick={() => void setStatus(c, "rejected")}>
                            Reject {c.name}
                          </button>
                        )}
                        {c.verification !== "pending" && (
                          <button type="button" className={smallBtnCls} disabled={busy} onClick={() => void setStatus(c, "pending")}>
                            Reset {c.name} to pending
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}

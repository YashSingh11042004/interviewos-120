"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { getCompanyInviteCode, listCompanyMembers } from "@/lib/hiring/api";
import { ErrorAlert, Badge, EmptyState, fmtDate, sectionCls, useAsync } from "./shared";

/** Invite code (owners and recruiters can see it) and the team list with roles. */
export function CompanyTeam({ companyId, userId }: { companyId: string; userId: string | null }) {
  const load = useAsync(
    async () => {
      const [code, members] = await Promise.all([getCompanyInviteCode(companyId), listCompanyMembers(companyId)]);
      return { code, members };
    },
    [companyId],
  );
  const [copied, setCopied] = useState(false);

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className={sectionCls} aria-labelledby="invite-heading">
        <h2 id="invite-heading" className="mb-2 text-sm font-semibold">Invite code</h2>
        <p className="mb-3 text-sm text-muted">
          Teammates who register as a recruiter and enter this code join your company. Share it only with people in your team.
        </p>
        {load.loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : load.data?.code ? (
          <div className="flex flex-wrap items-center gap-3">
            <code className="rounded-lg border border-line bg-panel2 px-3 py-2 font-mono text-base tracking-widest">{load.data.code}</code>
            <Btn onClick={() => void copyCode(load.data?.code ?? "")} aria-live="polite">
              {copied ? "Copied" : "Copy code"}
            </Btn>
          </div>
        ) : (
          <EmptyState>No invite code found for this company.</EmptyState>
        )}
      </section>

      <section className={sectionCls} aria-labelledby="team-heading">
        <h2 id="team-heading" className="mb-3 text-sm font-semibold">Team</h2>
        <ErrorAlert message={load.error} />
        {load.loading ? (
          <p className="text-sm text-muted">Loading…</p>
        ) : !load.data || load.data.members.length === 0 ? (
          <EmptyState>No team members yet.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {load.data.members.map((m) => (
              <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">
                    {m.full_name || "Name not shared"}
                    {m.user_id === userId && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}
                  </div>
                  <div className="text-xs text-muted">Joined {fmtDate(m.created_at)}</div>
                </div>
                <Badge tone={m.role === "owner" ? "accent" : "muted"}>{m.role === "owner" ? "Owner" : "Recruiter"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

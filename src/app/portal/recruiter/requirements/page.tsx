"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, TextField, fmtDate, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card } from "@/components/ui";
import { usePortalSession } from "@/lib/hiring/session";
import { getFreelanceProfile, listPublishedRequirements } from "@/lib/marketplace/api";
import { bonusSummary } from "@/lib/marketplace/format";

export default function RecruiterRequirementsPage() {
  return (
    <RoleGate allow={["freelance"]}>
      <RequirementsInner />
    </RoleGate>
  );
}

function RequirementsInner() {
  const s = usePortalSession();
  const [skill, setSkill] = useState("");
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState({ skill: "", q: "" });
  const profile = useAsync(async () => (s.userId ? getFreelanceProfile(s.userId) : null), [s.userId]);
  const list = useAsync(() => listPublishedRequirements({ skill: applied.skill || undefined, q: applied.q || undefined }), [applied.skill, applied.q]);

  const apply = (e: FormEvent) => {
    e.preventDefault();
    setApplied({ skill: skill.trim(), q: q.trim() });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Hiring requirements</h1>
        <p className="text-sm text-muted">Published requirements from verified companies. Read the bonus terms before you submit a candidate.</p>
      </div>
      {profile.data && profile.data.verification !== "verified" && (
        <Card><p className="text-sm text-muted">Your account is not verified yet, so you can browse requirements but cannot submit candidates.</p></Card>
      )}
      <form onSubmit={apply} className="grid gap-3 sm:grid-cols-3" aria-label="Filter requirements">
        <TextField id="rr-q" label="Search title" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
        <TextField id="rr-skill" label="Skill" value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. react" maxLength={40} />
        <div className="flex items-end gap-2"><Btn type="submit">Apply</Btn><Btn type="button" variant="ghost" onClick={() => { setQ(""); setSkill(""); setApplied({ skill: "", q: "" }); }}>Clear</Btn></div>
      </form>
      <ErrorAlert message={list.error} />
      {list.loading ? (
        <p className="text-sm text-muted">Loading requirements…</p>
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState>No published requirements match your search.</EmptyState>
      ) : (
        <ul className="grid gap-3" aria-label="Requirement list">
          {(list.data ?? []).map((r) => (
            <li key={r.id}>
              <Card className="space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <Link href={`/portal/recruiter/requirements/${r.id}`} className="font-semibold underline-offset-4 hover:underline">{r.title}</Link>
                    <p className="text-sm text-muted">{r.companies?.name ?? "Company"}{r.location ? ` · ${r.location}` : ""} · {r.work_mode}</p>
                  </div>
                  <Badge tone={r.urgency === "critical" || r.urgency === "high" ? "warn" : "muted"}>{r.urgency} urgency</Badge>
                </div>
                <p className="text-sm">Bonus: {bonusSummary(r)}{r.bonus_retention_days > 0 ? ` after ${r.bonus_retention_days} days` : ""}</p>
                <p className="text-xs text-muted">Deadline {fmtDate(r.deadline)} · {r.vacancies} vacancy(ies)</p>
                {r.required_skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">{r.required_skills.map((sk) => <span key={sk} className="rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] text-muted">{sk}</span>)}</div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

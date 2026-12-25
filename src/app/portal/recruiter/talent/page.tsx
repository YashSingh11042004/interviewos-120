"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { CandidateForm } from "@/components/marketplace/CandidateForm";
import { Badge, EmptyState, ErrorAlert, SelectField, TextField, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn, Card } from "@/components/ui";
import { usePortalSession } from "@/lib/hiring/session";
import { listRecruiterCandidates, saveRecruiterCandidate, type RecruiterCandidate } from "@/lib/marketplace/api";
import type { RecruiterCandidateInput } from "@/lib/marketplace/schemas";

const CONSENT_TONE: Record<string, "good" | "warn" | "bad" | "muted"> = {
  granted: "good", pending: "warn", declined: "bad", withdrawn: "bad", none: "muted",
};
const CONSENT_LABEL: Record<string, string> = {
  granted: "Consent granted", pending: "Awaiting consent", declined: "Declined", withdrawn: "Withdrawn", none: "No consent yet",
};

export default function TalentPoolPage() {
  return (
    <RoleGate allow={["freelance"]}>
      <TalentInner />
    </RoleGate>
  );
}

function TalentInner() {
  const s = usePortalSession();
  const uid = s.userId;
  const [skill, setSkill] = useState("");
  const [availability, setAvailability] = useState("");
  const [q, setQ] = useState("");
  const [applied, setApplied] = useState({ skill: "", availability: "", q: "" });
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const list = useAsync(
    async () => (uid ? listRecruiterCandidates(uid, { skill: applied.skill || undefined, availability: applied.availability || undefined, q: applied.q || undefined }) : []),
    [uid, applied.skill, applied.availability, applied.q],
  );

  const applyFilters = (e: FormEvent) => {
    e.preventDefault();
    setApplied({ skill: skill.trim(), availability, q: q.trim() });
  };

  const add = async (data: RecruiterCandidateInput) => {
    if (!uid) return;
    await saveRecruiterCandidate(uid, data);
    setShowForm(false);
    setNotice(`${data.full_name} added to your pool. Request consent before submitting.`);
    list.reload();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Candidates</h1>
          <p className="text-sm text-muted">Your private talent pool. Only you see contact details and resumes. A candidate can be submitted only after they consent.</p>
        </div>
        <Btn variant="primary" onClick={() => { setShowForm((v) => !v); setNotice(null); }} aria-expanded={showForm}>
          {showForm ? "Close form" : "Add candidate"}
        </Btn>
      </div>

      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
      {showForm && <CandidateForm submitLabel="Add to pool" onSubmit={add} />}

      <form onSubmit={applyFilters} className={`${sectionCls} grid gap-3 sm:grid-cols-4`} aria-label="Filter candidates">
        <TextField id="tf-q" label="Search by name" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} />
        <TextField id="tf-skill" label="Skill" value={skill} onChange={(e) => setSkill(e.target.value)} placeholder="e.g. node" maxLength={40} />
        <SelectField id="tf-avail" label="Availability" value={availability} onChange={(e) => setAvailability(e.target.value)}>
          <option value="">Any</option><option value="immediate">Immediate</option><option value="available">Available</option><option value="notice_period">Serving notice</option><option value="not_available">Not available</option>
        </SelectField>
        <div className="flex items-end gap-2"><Btn type="submit">Apply</Btn><Btn type="button" variant="ghost" onClick={() => { setQ(""); setSkill(""); setAvailability(""); setApplied({ skill: "", availability: "", q: "" }); }}>Clear</Btn></div>
      </form>

      <ErrorAlert message={list.error} />
      {list.loading ? (
        <p className="text-sm text-muted">Loading candidates…</p>
      ) : (list.data ?? []).length === 0 ? (
        <EmptyState>No candidates match. Add a candidate to start your pool.</EmptyState>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2" aria-label="Candidate list">
          {(list.data ?? []).map((c: RecruiterCandidate) => (
            <li key={c.id}>
              <Card className="flex h-full flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <Link href={`/portal/recruiter/talent/${c.id}`} className="font-semibold underline-offset-4 hover:underline">{c.full_name}</Link>
                  <Badge tone={CONSENT_TONE[c.consent_status] ?? "muted"}>{CONSENT_LABEL[c.consent_status] ?? c.consent_status}</Badge>
                </div>
                <p className="text-sm text-muted">{c.headline || "No headline"}</p>
                <p className="text-xs text-muted">{[c.location, c.years_experience != null ? `${c.years_experience} yrs` : null, c.specialization].filter(Boolean).join(" · ") || "Details not added"}</p>
                {c.skills.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">{c.skills.slice(0, 8).map((sk) => <span key={sk} className="rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] text-muted">{sk}</span>)}</div>
                )}
                <p className="mt-auto text-xs text-muted">Availability: {c.availability.replace("_", " ")}</p>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted">Signed in as {s.email ?? "your account"}. Candidates who have not consented are shown here but cannot be submitted.</p>
    </div>
  );
}

"use client";
import { useMemo, useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { NominateForm } from "@/components/portal/hr/NominateForm";
import { EmptyState, ErrorAlert, SelectField, Badge, TextField, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn } from "@/components/ui";
import { listCandidatePool, listCompanyOpenings, listPipeline, type PipelineRow } from "@/lib/hiring/api";
import { skillMatchPct } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import type { JobOpening } from "@/lib/hiring/types";

export default function TalentPage() {
  return (
    <RoleGate allow={["hr"]}>
      <TalentInner />
    </RoleGate>
  );
}

function TalentInner() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;

  const openings = useAsync(
    async () => {
      if (!companyId) return [] as JobOpening[];
      const all = await listCompanyOpenings(companyId);
      return all.filter((o) => o.status === "open" || o.status === "draft");
    },
    [companyId],
  );

  const [chosenId, setChosenId] = useState<string | null>(null);
  const opening = useMemo(() => {
    const list = openings.data ?? [];
    return list.find((o) => o.id === chosenId) ?? list[0] ?? null;
  }, [openings.data, chosenId]);
  const openingId = opening?.id ?? null;

  const [skillDraft, setSkillDraft] = useState("");
  const [skill, setSkill] = useState("");
  const pool = useAsync(() => listCandidatePool(skill || undefined), [skill]);

  const pipeline = useAsync(
    () => (openingId ? listPipeline(openingId) : Promise.resolve([] as PipelineRow[])),
    [openingId],
  );

  const [nominatingId, setNominatingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const inPipeline = useMemo(() => new Set((pipeline.data ?? []).map((r) => r.candidate_id)), [pipeline.data]);

  const rows = useMemo(() => {
    const list = pool.data ?? [];
    const scored = list.map((c) => ({
      c,
      match: opening ? skillMatchPct(c.skills, opening.skills) : null,
    }));
    return scored.sort((a, b) => (b.match ?? -1) - (a.match ?? -1));
  }, [pool.data, opening]);

  if (!companyId) return null;

  const nominate = (candidateId: string) => {
    setNominatingId(candidateId);
    setNotice(null);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Talent pool</h1>
        <p className="text-sm text-muted">
          Only candidates who turned on &ldquo;discoverable&rdquo; in their profile appear here. Candidates decide what to share, and contact details appear only when they choose to share them.
        </p>
      </div>

      <section className={sectionCls} aria-labelledby="nominate-for">
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            id="talent-opening"
            label="Nominate for role"
            value={openingId ?? ""}
            onChange={(e) => { setChosenId(e.target.value); setNominatingId(null); setNotice(null); }}
            disabled={!openings.data || openings.data.length === 0}
            hint="Only open roles accept nominations. Drafts show here so you can prepare, but nominations are rejected until the role is open."
          >
            {(openings.data ?? []).length === 0 && <option value="">No open or draft roles</option>}
            {(openings.data ?? []).map((o) => (
              <option key={o.id} value={o.id}>
                {o.title}{o.status === "draft" ? " (draft)" : ""}
              </option>
            ))}
          </SelectField>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => { e.preventDefault(); setSkill(skillDraft.trim()); }}
            aria-label="Filter talent by skill"
          >
            <div className="flex-1">
              <TextField id="talent-skill" label="Filter by one skill (optional)" value={skillDraft} onChange={(e) => setSkillDraft(e.target.value)} placeholder="e.g. react" maxLength={40} />
            </div>
            <Btn type="submit">Apply</Btn>
            {skill && <Btn type="button" variant="ghost" onClick={() => { setSkillDraft(""); setSkill(""); }}>Clear</Btn>}
          </form>
        </div>
        {opening && (
          <p className="mt-3 text-xs text-muted">
            Role skills: {opening.skills.length > 0 ? opening.skills.join(", ") : "none set. Match % is not shown."}
          </p>
        )}
      </section>

      <ErrorAlert message={openings.error ?? pool.error ?? pipeline.error} />

      {openings.loading || pool.loading ? (
        <p className="text-sm text-muted">Loading candidates…</p>
      ) : !opening ? (
        <EmptyState>Create an opening first. You can nominate candidates for an open or draft role.</EmptyState>
      ) : rows.length === 0 ? (
        <EmptyState>{skill ? `No discoverable candidates with the skill "${skill}".` : "No discoverable candidates yet."}</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Discoverable candidates">
          {rows.map(({ c, match }) => {
            const already = inPipeline.has(c.user_id);
            const nominating = nominatingId === c.user_id;
            return (
              <li key={c.user_id} className={`${sectionCls} space-y-2`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{c.full_name || "Unnamed candidate"}</span>
                      {match != null && <Badge tone={match >= 70 ? "good" : match >= 40 ? "warn" : "muted"}>{match}% skill match</Badge>}
                      {already && <Badge tone="accent">Already in pipeline</Badge>}
                    </div>
                    <p className="text-xs text-muted">{c.headline || "No headline"}</p>
                    <p className="text-xs text-muted">
                      {[c.location, c.years_experience != null ? `${c.years_experience} yrs` : null].filter(Boolean).join(" · ") || "Details not shared"}
                    </p>
                    {c.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {c.skills.slice(0, 12).map((sk) => (
                          <span key={sk} className="rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] text-muted">{sk}</span>
                        ))}
                      </div>
                    )}
                  </div>
                  {!already && !nominating && (
                    <Btn variant="primary" onClick={() => nominate(c.user_id)} disabled={!opening} aria-label={`Nominate ${c.full_name || "candidate"} for ${opening.title}`}>
                      Nominate
                    </Btn>
                  )}
                </div>
                {nominating && opening && (
                  <NominateForm
                    openingId={opening.id}
                    candidateId={c.user_id}
                    onCancel={() => setNominatingId(null)}
                    onDone={() => {
                      setNominatingId(null);
                      setNotice("Candidate nominated.");
                      pipeline.reload();
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {notice && <p role="status" className="text-sm text-good">{notice}</p>}
    </div>
  );
}

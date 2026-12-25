"use client";
import Link from "next/link";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, Field, sectionCls, useAsync, type BadgeTone } from "@/components/portal/hr/shared";
import { Btn } from "@/components/ui";
import { searchVault, type VaultSearch } from "@/lib/vault/api";
import { AVAILABILITY_LABEL } from "@/lib/vault/domain";

const SORTS: { value: string; label: string }[] = [
  { value: "updated_desc", label: "Recently updated" },
  { value: "name_asc", label: "Name A to Z" },
  { value: "experience_desc", label: "Most experience" },
  { value: "completeness_desc", label: "Most complete" },
];
const CONSENT_TONE: Record<string, BadgeTone> = { granted: "good", withdrawn: "bad", not_recorded: "warn" };
const PAGE_SIZE = 20;

export default function VaultListPage() {
  return (
    <RoleGate allow={["hr"]}>
      <Inner />
    </RoleGate>
  );
}

function parseList(v: string) {
  return v.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

function Inner() {
  const [draft, setDraft] = useState({ q: "", skills: "", minYears: "", location: "", availability: "", tag: "", consent: "", mode: "all" as "all" | "any" });
  const [applied, setApplied] = useState<{ filters: VaultSearch; sort: string }>({ filters: {}, sort: "updated_desc" });
  const [page, setPage] = useState(1);

  const results = useAsync(async () => {
    const f = applied.filters;
    const rows = await searchVault(f, applied.sort, page, PAGE_SIZE);
    return rows;
  }, [applied, page]);

  const total = results.data?.[0]?.total_count ?? 0;
  const pages = Math.max(1, Math.ceil(Number(total) / PAGE_SIZE));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const skills = parseList(draft.skills);
    const filters: VaultSearch = {
      ...(draft.q.trim() ? { q: draft.q.trim() } : {}),
      ...(skills.length && draft.mode === "all" ? { skills_all: skills } : {}),
      ...(skills.length && draft.mode === "any" ? { skills_any: skills } : {}),
      ...(draft.minYears !== "" ? { min_years: Number(draft.minYears) } : {}),
      ...(draft.location.trim() ? { location: draft.location.trim() } : {}),
      ...(draft.availability ? { availability: draft.availability } : {}),
      ...(draft.tag.trim() ? { tag: draft.tag.trim().toLowerCase() } : {}),
      ...(draft.consent ? { consent: draft.consent } : {}),
    };
    setPage(1);
    setApplied((a) => ({ ...a, filters }));
  };

  const clear = () => {
    setDraft({ q: "", skills: "", minYears: "", location: "", availability: "", tag: "", consent: "", mode: "all" });
    setPage(1);
    setApplied({ filters: {}, sort: applied.sort });
  };

  const inputCls = "mt-1 block w-full rounded-lg border border-line bg-panel p-2 text-sm";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Resume Vault</h1>
          <p className="text-sm text-muted">Candidates your company holds. Only your company&apos;s members can see these records.</p>
        </div>
        <Link href="/portal/hr/vault/new"><Btn variant="primary">Add candidate</Btn></Link>
      </div>

      <form onSubmit={submit} className={`${sectionCls} grid gap-3 sm:grid-cols-2 lg:grid-cols-4`} aria-label="Search candidates">
        <Field id="f-q" label="Name, title, company or education">
          <input id="f-q" className={inputCls} value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} maxLength={120} />
        </Field>
        <Field id="f-skills" label="Skills" hint="Comma separated">
          <input id="f-skills" className={inputCls} value={draft.skills} onChange={(e) => setDraft({ ...draft, skills: e.target.value })} maxLength={300} />
        </Field>
        <Field id="f-mode" label="Skill match">
          <select id="f-mode" className={inputCls} value={draft.mode} onChange={(e) => setDraft({ ...draft, mode: e.target.value as "all" | "any" })}>
            <option value="all">Has all of these</option>
            <option value="any">Has any of these</option>
          </select>
        </Field>
        <Field id="f-min" label="Minimum experience (years)">
          <input id="f-min" type="number" min={0} max={60} className={inputCls} value={draft.minYears} onChange={(e) => setDraft({ ...draft, minYears: e.target.value })} />
        </Field>
        <Field id="f-loc" label="Location">
          <input id="f-loc" className={inputCls} value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} maxLength={120} />
        </Field>
        <Field id="f-av" label="Availability">
          <select id="f-av" className={inputCls} value={draft.availability} onChange={(e) => setDraft({ ...draft, availability: e.target.value })}>
            <option value="">Any</option>
            {Object.entries(AVAILABILITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field id="f-tag" label="Tag">
          <input id="f-tag" className={inputCls} value={draft.tag} onChange={(e) => setDraft({ ...draft, tag: e.target.value })} maxLength={60} />
        </Field>
        <Field id="f-consent" label="Consent">
          <select id="f-consent" className={inputCls} value={draft.consent} onChange={(e) => setDraft({ ...draft, consent: e.target.value })}>
            <option value="">Any</option>
            <option value="granted">Granted</option>
            <option value="withdrawn">Withdrawn</option>
            <option value="not_recorded">Not recorded</option>
          </select>
        </Field>
        <div className="flex flex-wrap items-end gap-2 sm:col-span-2 lg:col-span-4">
          <Btn type="submit" variant="primary">Search</Btn>
          <Btn type="button" variant="ghost" onClick={clear}>Clear filters</Btn>
          <label className="ml-auto text-sm">
            <span className="mr-2 text-muted">Sort</span>
            <select aria-label="Sort results" className="rounded-lg border border-line bg-panel p-2 text-sm" value={applied.sort}
              onChange={(e) => { setPage(1); setApplied((a) => ({ ...a, sort: e.target.value })); }}>
              {SORTS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </label>
        </div>
      </form>

      <ErrorAlert message={results.error} />
      {results.loading ? (
        <p className="text-sm text-muted">Searching…</p>
      ) : (results.data ?? []).length === 0 ? (
        <EmptyState>{Object.keys(applied.filters).length > 0 ? "No candidates match these filters." : "No candidates yet. Add your first candidate to start the vault."}</EmptyState>
      ) : (
        <>
          <p className="text-sm text-muted" aria-live="polite">{total} candidate{Number(total) === 1 ? "" : "s"} · page {page} of {pages}</p>
          <ul className="space-y-3" aria-label="Candidates">
            {(results.data ?? []).map((c) => (
              <li key={c.id} className={`${sectionCls} flex flex-wrap items-start justify-between gap-3`}>
                <div className="min-w-0 space-y-1">
                  <Link href={`/portal/hr/vault/${c.id}`} className="font-semibold underline-offset-4 hover:underline">{c.full_name}</Link>
                  <p className="text-xs text-muted">
                    {[c.current_title, c.current_city, c.total_experience_years != null ? `${c.total_experience_years} yrs` : null].filter(Boolean).join(" · ") || "Details not recorded"}
                  </p>
                  {c.skills.length > 0 && (
                    <p className="flex flex-wrap gap-1.5 pt-1">
                      {c.skills.slice(0, 10).map((s) => <span key={s} className="rounded-md bg-panel2 px-1.5 py-0.5 text-[11px] text-muted">{s}</span>)}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <Badge tone={CONSENT_TONE[c.consent_status] ?? "muted"}>Consent: {c.consent_status.replace("_", " ")}</Badge>
                  <Badge tone="muted">Complete {c.profile_completeness}%</Badge>
                  <Badge tone="muted">{AVAILABILITY_LABEL[c.availability] ?? "Not stated"}</Badge>
                </div>
              </li>
            ))}
          </ul>
          <nav aria-label="Pagination" className="flex items-center justify-between gap-3">
            <Btn disabled={page <= 1 || results.loading} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Btn>
            <span className="text-sm text-muted">Page {page} of {pages}</span>
            <Btn disabled={page >= pages || results.loading} onClick={() => setPage((p) => p + 1)}>Next</Btn>
          </nav>
        </>
      )}
    </div>
  );
}

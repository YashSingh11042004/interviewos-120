"use client";
import Link from "next/link";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Btn } from "@/components/ui";
import { EmptyState, ErrorAlert, SelectField, TextField, fmtDate, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { listMarketplaceProjects, listSavedProjectIds, setProjectSaved, type MarketplaceProjectFilters } from "@/lib/marketplace/api";
import { getCompanyPublic } from "@/lib/marketplace/api-projects";
import { interestCountsFor } from "@/lib/marketplace/api-projects";
import { CATEGORY_LABEL, PROJECT_CATEGORIES } from "@/lib/marketplace/domain";
import { usePortalSession } from "@/lib/hiring/session";

const PAGE_SIZE = 20;

interface FilterForm {
  q: string;
  category: string;
  min_budget: string;
  max_budget: string;
  max_duration_weeks: string;
  skill: string;
  location: string;
}
const EMPTY: FilterForm = { q: "", category: "", min_budget: "", max_budget: "", max_duration_weeks: "", skill: "", location: "" };

export default function ProjectMarketplacePage() {
  return (
    <RoleGate allow={["hr"]}>
      <Marketplace />
    </RoleGate>
  );
}

function Marketplace() {
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const company = useAsync(() => (companyId ? getCompanyPublic(companyId) : Promise.resolve(null)), [companyId]);
  const [form, setForm] = useState<FilterForm>(EMPTY);
  const [applied, setApplied] = useState<FilterForm>(EMPTY);
  const [page, setPage] = useState(1);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filters: MarketplaceProjectFilters = {
    q: applied.q.trim() || undefined,
    category: applied.category || undefined,
    min_budget: applied.min_budget ? Number(applied.min_budget) : undefined,
    max_budget: applied.max_budget ? Number(applied.max_budget) : undefined,
    max_duration_weeks: applied.max_duration_weeks ? Number(applied.max_duration_weeks) : undefined,
    skill: applied.skill.trim() || undefined,
    location: applied.location.trim() || undefined,
  };

  const list = useAsync(async () => {
    const res = await listMarketplaceProjects(filters, page);
    const ids = res.rows.map((r) => r.id);
    const [counts, saved] = await Promise.all([interestCountsFor(ids), s.userId ? listSavedProjectIds(s.userId) : Promise.resolve([] as string[])]);
    return { ...res, counts, saved: new Set(saved) };
  }, [JSON.stringify(applied), page, s.userId]);

  const verified = company.data?.verification === "verified";
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));

  const toggleSave = async (projectId: string, saved: boolean) => {
    if (!s.userId) return;
    setBusyId(projectId);
    setError(null);
    try {
      await setProjectSaved(s.userId, projectId, !saved);
      list.reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update saved projects.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Project marketplace</h1>
        <p className="text-sm text-muted">Published projects from clients. Submit a proposal to bid; your quote is visible only to you and the client.</p>
      </div>

      {company.data && !verified && (
        <div className="rounded-lg border border-warn/40 bg-warn/10 px-4 py-3 text-sm">
          Your company is {company.data.verification === "rejected" ? "not verified" : "awaiting verification"}. You can browse projects, but bidding needs a verified company.
        </div>
      )}

      <form
        className={sectionCls}
        aria-label="Search projects"
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(form);
          setPage(1);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <TextField id="pm-q" label="Search title" maxLength={100} value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} />
          <SelectField id="pm-cat" label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            <option value="">All categories</option>
            {PROJECT_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
          </SelectField>
          <TextField id="pm-min" label="Budget minimum" type="number" min={0} value={form.min_budget} onChange={(e) => setForm({ ...form, min_budget: e.target.value })} />
          <TextField id="pm-max" label="Budget maximum" type="number" min={0} value={form.max_budget} onChange={(e) => setForm({ ...form, max_budget: e.target.value })} />
          <TextField id="pm-dur" label="Duration up to (weeks)" type="number" min={1} max={260} value={form.max_duration_weeks} onChange={(e) => setForm({ ...form, max_duration_weeks: e.target.value })} />
          <TextField id="pm-skill" label="Required skill" maxLength={40} value={form.skill} onChange={(e) => setForm({ ...form, skill: e.target.value })} hint="One technology, for example: react" />
          <TextField id="pm-loc" label="Client location" maxLength={80} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
        </div>
        <div className="mt-3 flex gap-2">
          <Btn type="submit" variant="primary">Search</Btn>
          <Btn type="button" onClick={() => { setForm(EMPTY); setApplied(EMPTY); setPage(1); }}>Clear</Btn>
        </div>
      </form>

      <ErrorAlert message={list.error ?? error} />
      {list.loading && <p className="text-sm text-muted">Loading projects…</p>}
      {!list.loading && (list.data?.rows.length ?? 0) === 0 && <EmptyState>No published projects match these filters yet.</EmptyState>}

      <ul className="space-y-3" aria-label="Projects">
        {(list.data?.rows ?? []).map((p) => {
          const saved = list.data?.saved.has(p.id) ?? false;
          return (
            <li key={p.id} className="rounded-2xl border border-line bg-panel p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <Link href={`/portal/projects/${p.id}`} className="font-semibold underline-offset-4 hover:underline">{p.title}</Link>
                  <p className="line-clamp-2 text-sm text-muted">{p.overview}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                    <span>{CATEGORY_LABEL[p.category]}</span>
                    <span>{p.budget_min != null && p.budget_max != null ? `${p.currency} ${p.budget_min.toLocaleString("en-IN")} to ${p.budget_max.toLocaleString("en-IN")}` : "Budget not set"}</span>
                    <span>{p.duration_weeks ? `${p.duration_weeks} weeks` : "Duration open"}</span>
                    <span>Deadline {fmtDate(p.proposal_deadline)}</span>
                    <span>{list.data?.counts[p.id] ?? 0} interested compan{(list.data?.counts[p.id] ?? 0) === 1 ? "y" : "ies"}</span>
                  </div>
                </div>
                <div className="flex shrink-0 gap-2">
                  <Btn disabled={busyId === p.id || !s.userId} aria-pressed={saved} onClick={() => toggleSave(p.id, saved)}>{saved ? "Saved" : "Save"}</Btn>
                  <Link href={`/portal/projects/${p.id}`}><Btn variant="primary">View</Btn></Link>
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      {(list.data?.total ?? 0) > PAGE_SIZE && (
        <nav aria-label="Pagination" className="flex items-center justify-between gap-3 text-sm">
          <Btn disabled={page <= 1 || list.loading} onClick={() => setPage((n) => Math.max(1, n - 1))}>Previous</Btn>
          <span className="text-muted">Page {page} of {pages}</span>
          <Btn disabled={page >= pages || list.loading} onClick={() => setPage((n) => Math.min(pages, n + 1))}>Next</Btn>
        </nav>
      )}
    </div>
  );
}

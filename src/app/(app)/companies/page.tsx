"use client";
import { useState } from "react";
import { Card, H, Btn } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { COMPANIES_KEY, type Company, type SourcedItem } from "@/lib/jobs/types";

const INIT: Company[] = [];
const blank = (): Company => ({ id: "", name: "", product: "", team: "", role: "", stack: "", culture: "", funding: [], layoffs: [], interviews: [] });
const inp = "w-full rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm";
const safeUrl = (u: string) => (/^https?:\/\//i.test(u) ? u : "");

function Sourced({ title, hint, items, onChange }: { title: string; hint: string; items: SourcedItem[]; onChange: (v: SourcedItem[]) => void }) {
  const [d, setD] = useState({ text: "", sourceUrl: "", date: "" });
  const add = () => {
    if (!d.text.trim() || !d.sourceUrl.trim() || !d.date) return;
    onChange([...items, { id: crypto.randomUUID(), ...d }]);
    setD({ text: "", sourceUrl: "", date: "" });
  };
  return (
    <div>
      <H>{title}</H>
      <p className="mb-1 text-xs text-muted">{hint}</p>
      <ul className="mb-2 space-y-1 text-sm">
        {items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center justify-between gap-2">
            <span>{i.text} ({i.date}){" "}
              {safeUrl(i.sourceUrl) ? <a className="text-accent underline" href={safeUrl(i.sourceUrl)} target="_blank" rel="noopener noreferrer">source</a> : <span className="text-muted">source: {i.sourceUrl}</span>}
            </span>
            <Btn variant="ghost" onClick={() => onChange(items.filter((x) => x.id !== i.id))}>Remove</Btn>
          </li>
        ))}
      </ul>
      <div className="grid gap-2 md:grid-cols-[2fr_2fr_1fr_auto]">
        <input aria-label={`${title} detail`} className={inp} placeholder="What" value={d.text} onChange={(e) => setD({ ...d, text: e.target.value })} />
        <input aria-label={`${title} source URL`} className={inp} placeholder="Source URL (required)" value={d.sourceUrl} onChange={(e) => setD({ ...d, sourceUrl: e.target.value })} />
        <input aria-label={`${title} date`} type="date" className={inp} value={d.date} onChange={(e) => setD({ ...d, date: e.target.value })} />
        <Btn onClick={add} disabled={!d.text.trim() || !d.sourceUrl.trim() || !d.date}>Add</Btn>
      </div>
    </div>
  );
}

export default function CompaniesPage() {
  const [list, setList] = useLocal<Company[]>(COMPANIES_KEY, INIT);
  const [form, setForm] = useState<Company | null>(null);

  const upsert = (c: Company) => setList((p) => (p.some((x) => x.id === c.id) ? p.map((x) => (x.id === c.id ? c : x)) : [...p, c]));
  const create = () => {
    if (!form || !form.name.trim()) return;
    upsert({ ...form, id: crypto.randomUUID() });
    setForm(null);
  };
  const patch = (c: Company, p: Partial<Company>) => upsert({ ...c, ...p });
  const text = (c: Company, k: "product" | "team" | "role" | "stack" | "culture", label: string) => (
    <label className="block text-xs text-muted">{label}
      <textarea rows={2} className={`${inp} mt-1 text-fg`} value={c[k]} onChange={(e) => patch(c, { [k]: e.target.value })} />
    </label>
  );

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <h1 className="text-xl font-semibold">Company Research</h1>
      <Card className="border-warn/50">
        <p className="text-sm"><strong className="text-warn">Warning:</strong> No company is guaranteed layoff-proof. Funding, headcount and stability can change quickly. Record only facts you have verified, and always attach a source URL and date. Nothing here is prefilled or endorsed.</p>
      </Card>

      {form ? (
        <Card className="space-y-2">
          <H>New company</H>
          <input aria-label="Company name" className={inp} placeholder="Company name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <div className="flex gap-2">
            <Btn variant="primary" onClick={create} disabled={!form.name.trim()}>Create card</Btn>
            <Btn onClick={() => setForm(null)}>Cancel</Btn>
          </div>
        </Card>
      ) : <Btn variant="primary" onClick={() => setForm(blank())}>Add company</Btn>}

      {list.length === 0 && <Card><p className="text-sm text-muted">No companies yet. Add one and fill in what you have verified yourself.</p></Card>}

      {list.map((c) => (
        <Card key={c.id} className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">{c.name}</h2>
            <Btn variant="ghost" onClick={() => { if (confirm(`Delete ${c.name}?`)) setList((p) => p.filter((x) => x.id !== c.id)); }}>Delete</Btn>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {text(c, "product", "Product / business model")}
            {text(c, "team", "Team")}
            {text(c, "role", "Role")}
            {text(c, "stack", "Tech stack")}
            {text(c, "culture", "Culture signals")}
          </div>
          <Sourced title="Funding" hint="Amount/round only if you can cite a source." items={c.funding} onChange={(v) => patch(c, { funding: v })} />
          <Sourced title="Verified layoff news" hint="Only reports from a source you checked." items={c.layoffs} onChange={(v) => patch(c, { layoffs: v })} />
          <Sourced title="Interview experiences" hint="Link where you read it and its date; experiences are anecdotal." items={c.interviews} onChange={(v) => patch(c, { interviews: v })} />
        </Card>
      ))}
    </div>
  );
}

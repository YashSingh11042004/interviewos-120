"use client";
import { useState } from "react";
import { Card, H } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { MILESTONES_KEY, PROJECTS, TOTAL_MILESTONES, milestoneId } from "@/lib/projects/data";

const INIT: Record<string, boolean> = {};

const List = ({ items }: { items: string[] }) => <ul className="list-disc space-y-0.5 pl-5 text-sm">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>;

export default function Projects() {
  const [done, setDone] = useLocal<Record<string, boolean>>(MILESTONES_KEY, INIT);
  const [open, setOpen] = useState(PROJECTS[0].id);
  const p = PROJECTS.find((x) => x.id === open) ?? PROJECTS[0];
  const count = (id: string, n: number) => Array.from({ length: n }, (_, i) => done[milestoneId(id, i)]).filter(Boolean).length;
  const total = PROJECTS.reduce((s, x) => s + count(x.id, x.milestones.length), 0);
  const toggle = (id: string) => setDone((d) => ({ ...d, [id]: !d[id] }));

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Portfolio Projects</h1>
        <p className="text-sm text-muted">{total} / {TOTAL_MILESTONES} milestones done. Tick only what you have actually built and run.</p>
      </header>
      <div role="tablist" aria-label="Projects" className="flex flex-wrap gap-2">
        {PROJECTS.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === p.id} onClick={() => setOpen(x.id)}
            className={`rounded-md border px-3 py-1.5 text-[13px] ${x.id === p.id ? "border-accent text-fg" : "border-line text-muted hover:text-fg"}`}>
            {x.name} <span className="font-mono text-xs">{count(x.id, x.milestones.length)}/{x.milestones.length}</span>
          </button>
        ))}
      </div>
      <Card>
        <p className="font-mono text-xs text-muted">{p.phase}</p>
        <h2 className="text-lg font-semibold">{p.name}</h2>
        <p className="mt-1 text-sm text-muted">{p.pitch}</p>
      </Card>
      <Card>
        <H>Milestones</H>
        <ul className="space-y-1">
          {p.milestones.map((m, i) => {
            const id = milestoneId(p.id, i);
            return (
              <li key={id}>
                <label className="flex cursor-pointer items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={!!done[id]} onChange={() => toggle(id)} />
                  <span className={done[id] ? "text-muted line-through" : ""}>{m}</span>
                </label>
              </li>
            );
          })}
        </ul>
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        <Card><H>Required features</H><List items={p.features} /></Card>
        <Card><H>Tech notes</H><List items={p.tech} /></Card>
        <Card><H>README checklist</H><List items={p.deliverables.readme} /></Card>
        <Card><H>Architecture doc</H><List items={p.deliverables.architecture} /></Card>
        <Card><H>API docs</H><List items={p.deliverables.apiDocs} /></Card>
        <Card><H>Tests</H><List items={p.deliverables.tests} /></Card>
        <Card><H>Docker</H><List items={p.deliverables.docker} /></Card>
        <Card><H>Deploy</H><List items={p.deliverables.deploy} /></Card>
        <Card><H>Demo checklist</H><List items={p.deliverables.demo} /></Card>
        <Card><H>Design trade-offs</H><List items={p.tradeoffs} /></Card>
        <Card><H>Known limitations (say these first)</H><List items={p.limitations} /></Card>
      </div>
      <Card>
        <H>Resume bullet templates</H>
        <p className="mb-2 text-xs text-warn">Templates only. Fill every [placeholder] with something you built and measured. Delete any bullet you cannot back up in an interview.</p>
        <List items={p.resumeTemplates} />
      </Card>
      <Card><H>How to explain it in an interview</H><p className="text-sm">{p.interviewExplanation}</p></Card>
    </div>
  );
}

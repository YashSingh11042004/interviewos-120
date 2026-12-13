"use client";
import { useMemo, useState } from "react";
import { Btn, Card, H } from "@/components/ui";
import { getDay } from "@/lib/curriculum";
import { useAppState } from "@/lib/store";
import { useLocal } from "@/lib/useLocal";

interface FreeNote { id: number; title: string; body: string }
const INIT: FreeNote[] = [];
const inp = "w-full rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm";

export default function Notes() {
  const s = useAppState();
  const [free, setFree] = useLocal<FreeNote[]>("notes-free", INIT);
  const [q, setQ] = useState("");
  const n = q.trim().toLowerCase();

  const dayNotes = useMemo(() =>
    Object.entries(s.notes).map(([d, text]) => ({ day: Number(d), text }))
      .filter((x) => x.text.trim() && (!n || `${x.text} ${getDay(x.day)?.title ?? ""}`.toLowerCase().includes(n)))
      .sort((a, b) => a.day - b.day), [s.notes, n]);
  const freeShown = free.filter((f) => !n || `${f.title} ${f.body}`.toLowerCase().includes(n));

  const add = () => setFree((p) => [{ id: (p.reduce((m, x) => Math.max(m, x.id), 0)) + 1, title: "", body: "" }, ...p]);
  const patch = (id: number, c: Partial<FreeNote>) => setFree((p) => p.map((f) => (f.id === id ? { ...f, ...c } : f)));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">Notes</h1>
      <input aria-label="Search notes" className={inp + " max-w-sm"} placeholder="Search notes..." value={q} onChange={(e) => setQ(e.target.value)} />

      <section>
        <div className="mb-2 flex items-center gap-3"><H>Free-form notes</H><Btn onClick={add}>New note</Btn></div>
        <div className="space-y-2">
          {freeShown.length === 0 && <Card className="text-sm text-muted">{free.length ? "No matches." : "No free-form notes yet."}</Card>}
          {freeShown.map((f) => (
            <Card key={f.id} className="space-y-2">
              <input aria-label="Note title" className={inp} placeholder="Title" value={f.title} onChange={(e) => patch(f.id, { title: e.target.value })} />
              <textarea aria-label="Note body" className={inp} rows={4} value={f.body} onChange={(e) => patch(f.id, { body: e.target.value })} />
              <Btn variant="ghost" onClick={() => setFree((p) => p.filter((x) => x.id !== f.id))}>Delete</Btn>
            </Card>
          ))}
        </div>
      </section>

      <section>
        <H>Per-day notes</H>
        <div className="space-y-2">
          {dayNotes.length === 0 && <Card className="text-sm text-muted">{n ? "No matches." : "Notes you write on a day appear here."}</Card>}
          {dayNotes.map((x) => (
            <Card key={x.day}>
              <div className="text-xs text-muted">Day {x.day}{getDay(x.day) && ` · ${getDay(x.day)!.title}`}</div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{x.text}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

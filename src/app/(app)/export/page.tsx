"use client";
import { useState } from "react";
import { Btn, Card, H } from "@/components/ui";
import { CURRICULUM, getDay } from "@/lib/curriculum";
import { currentDay } from "@/lib/engine/scheduler";
import { PRINT_CSS, printNow } from "@/lib/export/print";
import { useAppState } from "@/lib/store";
import { useLocal } from "@/lib/useLocal";

type View = "daily" | "weekly" | "roadmap" | "dsa" | "resume";
const VIEWS: { id: View; label: string }[] = [
  { id: "daily", label: "Today's mission" },
  { id: "weekly", label: "Weekly plan" },
  { id: "roadmap", label: "Full 120-day roadmap" },
  { id: "dsa", label: "DSA revision sheet" },
  { id: "resume", label: "Resume checklist" },
];
const RESUME = [
  "One page, reverse-chronological, no photo or personal ID numbers",
  "Every bullet starts with a verb and states what you did and how it was measured",
  "Every number on it is real and can be explained in an interview",
  "Projects listed only if built, runnable and linked from a README you control",
  "Skills list limited to what you can discuss for 10 minutes",
  "Tailor the top third to each role; keep one master version",
  "Proofread for tense, spelling and consistent dates",
  "Export to PDF and open it to check the layout",
];

interface DsaItem { id?: string; title?: string; name?: string; nextDue?: string; lapses?: number; attempts?: number }
const DSA_INIT: unknown = {};
const asList = (v: unknown): DsaItem[] => (Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v) : []);
const TOTAL_WEEKS = Math.ceil(CURRICULUM.length / 7);

function DayBlock({ n }: { n: number }) {
  const d = getDay(n);
  if (!d) return null;
  return (
    <section className="mb-4">
      <h3 className="font-semibold">Day {d.day}: {d.title} <span className="text-xs font-normal text-muted">(~{d.estimatedMinutes / 60}h, {d.difficulty})</span></h3>
      <ul className="list-disc pl-5 text-sm">
        {d.blocks.map((b) => <li key={b.block}>Block {b.block} ({b.minutes}m): {b.title}</li>)}
      </ul>
      <p className="text-sm"><b>Task:</b> {d.codingTask}</p>
    </section>
  );
}

export default function ExportPage() {
  const s = useAppState();
  const cur = currentDay(s.progress, CURRICULUM.length);
  const [view, setView] = useState<View>("daily");
  const [week, setWeek] = useState(Math.ceil(cur / 7));
  const [dsaRaw] = useLocal<unknown>("dsa-revisions", DSA_INIT);
  const dsa = asList(dsaRaw);
  const weekDays = Array.from({ length: 7 }, (_, i) => (week - 1) * 7 + i + 1).filter((n) => n <= CURRICULUM.length);

  return (
    <div className="space-y-5">
      <style>{PRINT_CSS}</style>
      <header className="no-print">
        <h1 className="text-2xl font-semibold tracking-tight">Export / Print</h1>
        <p className="text-sm text-muted">Choose a view, press Print, then pick &quot;Save as PDF&quot; in the print dialog.</p>
      </header>
      <div className="no-print flex flex-wrap items-center gap-2">
        {VIEWS.map((v) => <Btn key={v.id} variant={view === v.id ? "primary" : "default"} aria-pressed={view === v.id} onClick={() => setView(v.id)}>{v.label}</Btn>)}
        {view === "weekly" && (
          <label className="flex items-center gap-1 text-sm">Week
            <select value={week} onChange={(e) => setWeek(Number(e.target.value))} className="rounded-md border border-line bg-panel2 p-1.5">
              {Array.from({ length: TOTAL_WEEKS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </label>
        )}
        <Btn variant="primary" onClick={printNow} className="ml-auto">Print / Save as PDF</Btn>
      </div>
      <Card className="print-area">
        {view === "daily" && (<><H>Today&apos;s mission</H><DayBlock n={cur} />{getDay(cur)?.objectives.map((o, i) => <p key={i} className="text-sm">[ ] {o}</p>)}</>)}
        {view === "weekly" && (<><H>Week {week} plan</H>{weekDays.map((n) => <DayBlock key={n} n={n} />)}</>)}
        {view === "roadmap" && (
          <><H>120-day roadmap</H>
            <ol className="space-y-0.5 text-sm">{CURRICULUM.map((d) => <li key={d.day}>Day {d.day} (Phase {d.phase}): {d.title}</li>)}</ol></>
        )}
        {view === "dsa" && (
          <><H>DSA revision sheet</H>
            {dsa.length === 0 ? <p className="text-sm text-muted">No DSA revision items recorded yet.</p> : (
              <table className="w-full text-left text-sm"><thead><tr><th>Problem</th><th>Next due</th><th>Lapses</th><th>Notes</th></tr></thead>
                <tbody>{dsa.map((d, i) => <tr key={i} className="border-t border-line"><td>{d.title ?? d.name ?? d.id ?? "-"}</td><td>{d.nextDue ?? "-"}</td><td>{d.lapses ?? 0}</td><td>&nbsp;</td></tr>)}</tbody></table>
            )}</>
        )}
        {view === "resume" && (<><H>Resume checklist</H><ul className="space-y-1 text-sm">{RESUME.map((r) => <li key={r}>[ ] {r}</li>)}</ul></>)}
      </Card>
    </div>
  );
}

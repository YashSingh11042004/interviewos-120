"use client";
import Link from "next/link";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Card, H, Stat } from "@/components/ui";
import { CURRICULUM, PHASES } from "@/lib/curriculum";
import { readiness } from "@/lib/engine/readiness";
import { currentDay } from "@/lib/engine/scheduler";
import { dueItems, mastery } from "@/lib/engine/spaced-repetition";
import { todayISO, useAppState } from "@/lib/store";
import { dayTitle } from "@/lib/actions";
import { useLocal } from "@/lib/useLocal";
import { DSA_TOTAL } from "@/lib/dsa/problems";

const E_DSA: Record<string, { solved?: boolean }> = {};
const E_MOCK: { score: number }[] = [];
const E_JOBS: { status?: string }[] = [];
const E_MS: Record<string, boolean> = {};

const last7 = () =>
  Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  });

export default function Overview() {
  const s = useAppState();
  const [dsa] = useLocal("dsa-revisions", E_DSA);
  const [mocks] = useLocal("mock-interviews", E_MOCK);
  const [jobs] = useLocal("jobs", E_JOBS);
  const [ms] = useLocal("project-milestones", E_MS);
  const cur = currentDay(s.progress, CURRICULUM.length);
  const done = Object.values(s.progress).filter((p) => p.completed).length;
  const minutes = s.sessions.reduce((a, b) => a + b.minutes, 0);
  const week = last7().map((date) => ({ date: date.slice(5), hours: +(s.sessions.filter((x) => x.date === date).reduce((a, b) => a + b.minutes, 0) / 60).toFixed(1) }));
  const activeDays = week.filter((w) => w.hours > 0).length;
  const items = Object.values(s.revisions);
  const due = dueItems(items, todayISO());
  const attempted = items.filter((i) => i.attempts > 0);
  const r = readiness({
    daysCompleted: done, dsaSolved: Object.values(dsa).filter((x) => x?.solved).length, dsaTarget: DSA_TOTAL,
    avgMastery: attempted.length ? attempted.reduce((a, i) => a + mastery(i), 0) / attempted.length : 0,
    mockScores: Array.isArray(mocks) ? mocks.map((m) => m.score) : [], projectsMilestonesDone: Object.values(ms).filter(Boolean).length, projectsMilestonesTotal: 36, applications: Array.isArray(jobs) ? jobs.length : 0, interviews: 0,
  });
  const phase = PHASES.find((p) => cur >= p.days[0] && cur <= p.days[1]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Day {cur} <span className="text-muted">of 120</span></h1>
        <p className="text-sm text-muted">{phase ? `Phase ${phase.id}: ${phase.name}` : ""} · {dayTitle(cur)}</p>
        <Link href="/today" className="mt-3 inline-block rounded-md bg-accent px-3 py-1.5 text-[13px] font-medium text-black">Open today&apos;s mission</Link>
      </header>
      <Card>
        <H>Phase progress</H>
        <div className="grid gap-2 md:grid-cols-3">
          {PHASES.map((p) => {
            const total = p.days[1] - p.days[0] + 1;
            const n = Object.values(s.progress).filter((x) => x.completed && x.day >= p.days[0] && x.day <= p.days[1]).length;
            return (
              <div key={p.id} className="text-xs">
                <div className="mb-1 flex justify-between text-muted"><span>{p.id}. {p.name}</span><span className="font-mono">{n}/{total}</span></div>
                <progress className="h-1.5 w-full accent-[#7c9cff]" value={n} max={total} aria-label={`Phase ${p.id} progress`} />
              </div>
            );
          })}
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Days completed" value={done} sub={`${120 - done} remaining`} />
        <Stat label="Study time" value={`${(minutes / 60).toFixed(1)}h`} sub="tracked, not estimated" />
        <Stat label="Active days (7d)" value={`${activeDays}/7`} />
        <Stat label="Revision due" value={due.length} sub={due.length ? "see Revision Center" : "nothing due"} />
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Card className="md:col-span-2">
          <H>Hours per day, last 7 days</H>
          <div className="h-44">
            <ResponsiveContainer>
              <BarChart data={week}>
                <XAxis dataKey="date" stroke="#8b929c" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip cursor={{ fill: "rgba(255,255,255,.04)" }} contentStyle={{ background: "#13161a", border: "1px solid #1f2329", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="hours" fill="#7c9cff" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <H>Readiness (evidence-based)</H>
          <div className="font-mono text-3xl tabular-nums">{r.score}<span className="text-base text-muted">/100</span></div>
          <p className="mt-2 text-xs text-warn">{r.caveat}</p>
          <ul className="mt-3 space-y-1 text-xs text-muted">
            {r.parts.map((p) => <li key={p.label} className="flex justify-between"><span>{p.label}</span><span className="font-mono">{Math.round(p.value * 100)}%</span></li>)}
          </ul>
        </Card>
      </div>
          </div>
  );
}

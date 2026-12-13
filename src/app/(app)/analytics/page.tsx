"use client";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card, H, Stat } from "@/components/ui";
import { PHASES } from "@/lib/curriculum";
import { dayTitle } from "@/lib/actions";
import { readiness } from "@/lib/engine/readiness";
import { addDays, mastery, type RevisionItem } from "@/lib/engine/spaced-repetition";
import { todayISO, useAppState } from "@/lib/store";
import { MILESTONES_KEY, TOTAL_MILESTONES } from "@/lib/projects/data";
import { useLocal } from "@/lib/useLocal";

/** Minimal shapes: other modules own these keys, so every field is optional and read defensively. */
interface DsaItem { id?: string; title?: string; name?: string; attempts?: number; lapses?: number; stage?: number; confidence?: number; correctStreak?: number; topic?: string }
interface Mock { date?: string; score?: number; overall?: number; total?: number }
interface Job { status?: string }

const DSA_INIT: unknown = {};
const MOCK_INIT: unknown = [];
const JOBS_INIT: unknown = [];
const MS_INIT: Record<string, boolean> = {};
const DSA_TARGET = 150;

const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : v && typeof v === "object" ? (Object.values(v as object) as T[]) : []);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

export default function Analytics() {
  const s = useAppState();
  const [dsaRaw] = useLocal<unknown>("dsa-revisions", DSA_INIT);
  const [mockRaw] = useLocal<unknown>("mock-interviews", MOCK_INIT);
  const [jobsRaw] = useLocal<unknown>("jobs", JOBS_INIT);
  const [ms] = useLocal<Record<string, boolean>>(MILESTONES_KEY, MS_INIT);

  const today = todayISO();
  const days = Object.values(s.progress);
  const completed = days.filter((d) => d.completed);
  const minutes = s.sessions.reduce((a, x) => a + x.minutes, 0);

  const activeDates = new Set<string>([...s.sessions.map((x) => x.date), ...completed.flatMap((d) => (d.completedAt ? [d.completedAt] : []))]);
  const weeks = Array.from({ length: 8 }, (_, i) => {
    const end = addDays(today, -7 * (7 - i));
    let n = 0;
    for (let k = 0; k < 7; k++) if (activeDates.has(addDays(end, -k))) n++;
    return { week: `W${i + 1}`, days: n };
  });

  const phases = PHASES.map((p) => ({ ...p, done: completed.filter((d) => d.day >= p.days[0] && d.day <= p.days[1]).length, total: p.days[1] - p.days[0] + 1 }));

  const mocks = list<Mock>(mockRaw).map((m, i) => ({ n: i + 1, score: num(m?.score) ?? num(m?.overall) ?? num(m?.total), date: m?.date })).filter((m): m is { n: number; score: number; date: string | undefined } => m.score !== undefined);
  const mockScores = mocks.map((m) => m.score);

  const jobs = list<Job>(jobsRaw);
  const st = (j: Job) => (j?.status ?? "").toLowerCase();
  const applied = jobs.filter((j) => !["", "wishlist", "saved", "target", "to apply", "to-apply"].includes(st(j))).length;
  const interviews = jobs.filter((j) => /interview|onsite|offer|screen/.test(st(j))).length;

  const dsa = list<DsaItem>(dsaRaw);
  const dsaAsRev: RevisionItem[] = dsa.map((d, i) => ({ id: d.id ?? String(i), stage: d.stage ?? -1, nextDue: today, attempts: d.attempts ?? 0, correctStreak: d.correctStreak ?? 0, lapses: d.lapses ?? 0, confidence: d.confidence ?? 0 }));
  const attempted = dsaAsRev.filter((d) => d.attempts > 0);
  const avgMastery = attempted.length ? attempted.reduce((a, d) => a + mastery(d), 0) / attempted.length : 0;

  const weak = [
    ...dsa.filter((d) => (d.lapses ?? 0) > 0).map((d) => ({ name: d.title ?? d.name ?? d.id ?? "DSA item", lapses: d.lapses ?? 0 })),
    ...Object.values(s.revisions).filter((r) => r.lapses > 0).map((r) => ({ name: dayTitle(Number(r.id.split(":")[1])), lapses: r.lapses })),
  ].sort((a, b) => b.lapses - a.lapses).slice(0, 8);

  const msDone = Object.values(ms).filter(Boolean).length;
  const r = readiness({ daysCompleted: completed.length, dsaSolved: attempted.length, dsaTarget: DSA_TARGET, avgMastery, mockScores, projectsMilestonesDone: msDone, projectsMilestonesTotal: TOTAL_MILESTONES, applications: applied, interviews });
  const noData = completed.length === 0 && mocks.length === 0 && jobs.length === 0;

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
        <p className="text-sm text-muted">Computed only from activity you have recorded. Empty means nothing recorded yet.</p>
      </header>
      {noData && <Card><p className="text-sm text-muted">No activity recorded yet. Complete a day, log a mock interview or add a job and this page fills in.</p></Card>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Days completed" value={`${completed.length}/120`} />
        <Stat label="Study hours (timed)" value={(minutes / 60).toFixed(1)} sub="Only timer-logged minutes" />
        <Stat label="Applications" value={applied} sub={`${interviews} reached interview stage`} />
        <Stat label="Interview conversion" value={applied ? `${Math.round((interviews / applied) * 100)}%` : "n/a"} sub={applied ? `${interviews}/${applied}` : "No applications yet"} />
      </div>
      <Card>
        <H>Weekly consistency (active days per week, last 8 weeks)</H>
        <div className="h-44" role="img" aria-label="Active days per week">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={weeks}>
              <CartesianGrid stroke="#1f2329" />
              <XAxis dataKey="week" stroke="#8b929c" fontSize={12} />
              <YAxis domain={[0, 7]} allowDecimals={false} stroke="#8b929c" fontSize={12} />
              <Tooltip contentStyle={{ background: "#0e1013", border: "1px solid #1f2329" }} />
              <Line type="monotone" dataKey="days" stroke="#7c9cff" strokeWidth={2} dot />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <Card>
        <H>Phase progress</H>
        <ul className="space-y-2">
          {phases.map((p) => (
            <li key={p.id} className="text-sm">
              <div className="flex justify-between"><span>{p.id}. {p.name}</span><span className="font-mono text-xs text-muted">{p.done}/{p.total}</span></div>
              <progress className="h-1.5 w-full accent-[#7c9cff]" value={p.done} max={p.total} aria-label={`${p.name} progress`} />
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <H>Mock interview score trend</H>
        {mocks.length === 0 ? <p className="text-sm text-muted">No mock interviews recorded.</p> : (
          <div className="h-48" role="img" aria-label="Mock score trend">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mocks}>
                <CartesianGrid stroke="#1f2329" />
                <XAxis dataKey="n" stroke="#8b929c" fontSize={12} />
                <YAxis stroke="#8b929c" fontSize={12} />
                <Tooltip contentStyle={{ background: "#0e1013", border: "1px solid #1f2329" }} />
                <Line type="monotone" dataKey="score" stroke="#4ade80" strokeWidth={2} dot />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
      <div className="grid gap-3 md:grid-cols-2">
        <Card>
          <H>Weak topics (revision lapses)</H>
          {weak.length === 0 ? <p className="text-sm text-muted">No lapses recorded.</p> : <ul className="text-sm">{weak.map((w, i) => <li key={i} className="flex justify-between border-t border-line py-1 first:border-0"><span>{w.name}</span><span className="font-mono text-xs text-warn">{w.lapses}</span></li>)}</ul>}
        </Card>
        <Card>
          <H>Readiness (preparation signal)</H>
          <p className="font-mono text-3xl tabular-nums">{r.score}<span className="text-sm text-muted">/100</span></p>
          <p className="text-xs text-muted">Confidence: {r.confidence}</p>
          <ul className="mt-2 text-xs text-muted">{r.parts.map((p) => <li key={p.label} className="flex justify-between"><span>{p.label} ({Math.round(p.weight * 100)}%)</span><span>{Math.round(p.value * 100)}%</span></li>)}</ul>
          <p className="mt-2 text-xs text-warn">{r.caveat}</p>
        </Card>
      </div>
      <p className="text-xs text-muted">Projects: {msDone}/{TOTAL_MILESTONES} milestones. DSA target for readiness is {DSA_TARGET} attempted problems.</p>
    </div>
  );
}

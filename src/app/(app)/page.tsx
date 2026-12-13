"use client";
import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenCheck,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  Clock3,
  Flame,
  Target,
} from "lucide-react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis } from "recharts";
import { Card, H } from "@/components/ui";
import { FocusTimer } from "@/components/FocusTimer";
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
  const todayMinutes = s.sessions
    .filter((session) => session.date === todayISO())
    .reduce((a, session) => a + session.minutes, 0);
  const week = last7().map((date) => ({
    date: date.slice(5),
    hours: +(s.sessions.filter((x) => x.date === date).reduce((a, b) => a + b.minutes, 0) / 60).toFixed(1),
  }));
  const activeDays = week.filter((w) => w.hours > 0).length;
  const items = Object.values(s.revisions);
  const due = dueItems(items, todayISO());
  const attempted = items.filter((i) => i.attempts > 0);
  const r = readiness({
    daysCompleted: done,
    dsaSolved: Object.values(dsa).filter((x) => x?.solved).length,
    dsaTarget: DSA_TOTAL,
    avgMastery: attempted.length ? attempted.reduce((a, i) => a + mastery(i), 0) / attempted.length : 0,
    mockScores: Array.isArray(mocks) ? mocks.map((m) => m.score) : [],
    projectsMilestonesDone: Object.values(ms).filter(Boolean).length,
    projectsMilestonesTotal: 36,
    applications: Array.isArray(jobs) ? jobs.length : 0,
    interviews: 0,
  });
  const phase = PHASES.find((p) => cur >= p.days[0] && cur <= p.days[1]);
  const today = CURRICULUM.find((day) => day.day === cur);
  const dailyMinutes = s.sessions
    .filter((session) => session.date === todayISO())
    .reduce((total, session) => total + session.minutes, 0);

  return (
    <div className="space-y-7 pb-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" />
            Your interview command center
          </p>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Make today count.</h1>
          <p className="mt-1 text-sm text-muted">
            Day {String(cur).padStart(2, "0")} of 120 <span className="mx-1.5 text-line">/</span>
            {phase ? `Phase ${phase.id}: ${phase.name}` : "Your plan, at a glance"}
          </p>
        </div>
        <Link
          href="/today"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
        >
          Continue today <ArrowUpRight size={16} aria-hidden="true" />
        </Link>
      </header>

      <section className="grid gap-4 lg:grid-cols-[1.05fr_0.95fr]" aria-label="Today's plan and focus timer">
        <div className="relative flex min-h-[300px] flex-col justify-between overflow-hidden rounded-[26px] bg-[#18213b] p-6 text-white shadow-lg shadow-slate-900/10 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full border border-white/[0.07]" />
          <div className="pointer-events-none absolute -right-5 -top-9 h-48 w-48 rounded-full border border-white/[0.07]" />
          <div className="relative">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-300">
              <CalendarDays size={13} aria-hidden="true" />
              Today&apos;s mission
            </div>
            <p className="text-sm text-slate-300">The next step in your plan</p>
            <h2 className="mt-1 max-w-md text-2xl font-semibold leading-tight tracking-tight sm:text-[30px]">
              {dayTitle(cur)}
            </h2>
            <p className="mt-3 max-w-md text-sm leading-6 text-slate-300">
              {today?.lesson ?? "Build interview confidence with one focused session at a time."}
            </p>
          </div>
          <div className="relative mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-white/10 pt-5">
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Plan progress</div>
              <div className="mt-1 text-sm font-semibold">{done} of 120 days complete</div>
            </div>
            <div className="h-8 w-px bg-white/10" />
            <div>
              <div className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Logged today</div>
              <div className="mt-1 text-sm font-semibold">{dailyMinutes} minutes</div>
            </div>
            <Link href="/today" aria-label="Open today's mission" className="ml-auto grid h-10 w-10 place-items-center rounded-full bg-[#a5f0d1] text-[#18213b] transition hover:scale-105">
              <ArrowUpRight size={19} aria-hidden="true" />
            </Link>
          </div>
        </div>

        <FocusTimer day={cur} blocks={today?.blocks ?? []} />
      </section>

      <section aria-label="Your progress at a glance" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Metric icon={Check} label="Days completed" value={done} note={`${120 - done} left in your plan`} color="violet" />
        <Metric icon={Clock3} label="Study time" value={`${(minutes / 60).toFixed(1)}h`} note="Time you actually logged" color="blue" />
        <Metric icon={Flame} label="Active this week" value={`${activeDays}/7`} note="Days with a study session" color="orange" />
        <Metric icon={BookOpenCheck} label="Reviews due" value={due.length} note={due.length ? "Keep your recall sharp" : "You're all caught up"} color="green" />
      </section>

      <section aria-labelledby="roadmap-heading">
        <div className="mb-3 flex items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">The long game</p>
            <h2 id="roadmap-heading" className="mt-1 text-lg font-semibold tracking-tight">Your 120-day roadmap</h2>
          </div>
          <Link href="/roadmap" className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline">
            View roadmap <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {PHASES.map((p) => {
            const total = p.days[1] - p.days[0] + 1;
            const n = Object.values(s.progress).filter(
              (x) => x.completed && x.day >= p.days[0] && x.day <= p.days[1],
            ).length;
            const isCurrent = cur >= p.days[0] && cur <= p.days[1];
            return (
              <Card key={p.id} className={`p-4 transition-shadow hover:shadow-md ${isCurrent ? "border-accent/30 ring-1 ring-accent/10" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">Phase {String(p.id).padStart(2, "0")}</p>
                    <h3 className="mt-1 text-sm font-semibold">{p.name}</h3>
                  </div>
                  <span className={`rounded-lg px-2 py-1 font-mono text-[11px] ${isCurrent ? "bg-accent/10 text-accent" : "bg-panel2 text-muted"}`}>
                    {n}/{total}
                  </span>
                </div>
                <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-panel2">
                  <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(n / total) * 100}%` }} />
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.4fr_0.8fr]">
        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex items-start justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Consistency</p>
              <h2 className="mt-1 text-base font-semibold">Study time this week</h2>
            </div>
            <span className="rounded-lg bg-panel2 px-2.5 py-1.5 text-[11px] font-medium text-muted">Last 7 days</span>
          </div>
          <div className="h-48">
            <ResponsiveContainer>
              <BarChart data={week} margin={{ top: 8, right: 4, bottom: 0, left: -24 }}>
                <XAxis dataKey="date" stroke="#8992a2" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  cursor={{ fill: "rgba(91,91,214,.06)" }}
                  contentStyle={{ background: "#fff", border: "1px solid #e6e8ed", borderRadius: 12, fontSize: 12, boxShadow: "0 8px 24px rgba(20,30,50,.08)" }}
                  formatter={(value) => [`${value}h`, "Study time"]}
                />
                <Bar dataKey="hours" fill="#625cf5" radius={[6, 6, 2, 2]} maxBarSize={38} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">Evidence, not guesses</p>
              <h2 className="mt-1 text-base font-semibold">Interview readiness</h2>
            </div>
            <Target size={18} className="text-accent" aria-hidden="true" />
          </div>
          <div className="mt-5 flex items-end gap-1.5">
            <span className="text-4xl font-semibold tracking-tight">{r.score}</span>
            <span className="mb-1 text-sm text-muted">/100</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">{r.caveat}</p>
          <ul className="mt-4 space-y-3 border-t border-line pt-4">
            {r.parts.map((part) => (
              <li key={part.label} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-muted">{part.label}</span>
                <span className="font-mono font-medium tabular-nums">{Math.round(part.value * 100)}%</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>

      <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 py-1 text-center text-xs text-muted">
        <BriefcaseBusiness size={14} aria-hidden="true" />
        Your plan stays local and private. Progress is based on work you&apos;ve actually logged.
      </div>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
  note,
  color,
}: {
  icon: typeof Check;
  label: string;
  value: string | number;
  note: string;
  color: "violet" | "blue" | "orange" | "green";
}) {
  const tones = {
    violet: "bg-violet-50 text-violet-600",
    blue: "bg-blue-50 text-blue-600",
    orange: "bg-orange-50 text-orange-600",
    green: "bg-emerald-50 text-emerald-600",
  };
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        <span className={`grid h-8 w-8 place-items-center rounded-xl ${tones[color]}`}>
          <Icon size={16} aria-hidden="true" />
        </span>
      </div>
      <div className="mt-3 text-2xl font-semibold tracking-tight tabular-nums">{value}</div>
      <p className="mt-1 text-[11px] text-muted">{note}</p>
    </Card>
  );
}

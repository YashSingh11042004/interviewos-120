"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Btn, Card, H } from "@/components/ui";
import { CURRICULUM, getDay } from "@/lib/curriculum";
import { collectCarry, currentDay, planToday } from "@/lib/engine/scheduler";
import { addMinutes, completeDay, saveNote, setBlockStatus } from "@/lib/actions";
import { useAppState } from "@/lib/store";

const nowMs = () => Date.now();
const MSGS = ["Solid day. Evidence beats feelings: check your revision queue tomorrow.", "Done. Consistency compounds; keep tests honest.", "Day complete. The next one unlocks; revision is scheduled."];

export default function Today() {
  const s = useAppState();
  const cur = currentDay(s.progress, CURRICULUM.length);
  const day = getDay(cur);
  const [timer, setTimer] = useState<{ block: "A" | "B" | "C" | "D"; start: number } | null>(null);
  const [celebrate, setCelebrate] = useState<string | null>(null);
  if (!day) return <p>No day found.</p>;
  const carry = Array.from({ length: cur - 1 }, (_, i) => i + 1).flatMap((d) => {
    const p = s.progress[d];
    const pl = getDay(d);
    return p && pl ? collectCarry(pl, p).filter((c) => p.blocks[c.block].status === "deferred") : [];
  });
  const plan = planToday(day, carry);
  const prog = s.progress[cur];
  const stop = () => {
    if (!timer) return;
    addMinutes(cur, timer.block, Math.max(1, Math.round((nowMs() - timer.start) / 60000)));
    setTimer(null);
  };
  const finish = () => {
    if (timer) stop();
    completeDay(cur);
    setCelebrate(MSGS[cur % MSGS.length]);
    setTimeout(() => setCelebrate(null), 3500);
  };

  return (
    <div className="space-y-5">
      <header>
        <p className="font-mono text-xs text-muted">DAY {day.day} · PHASE {day.phase} · {day.difficulty.toUpperCase()} · ~{day.estimatedMinutes / 60}h{day.kind !== "normal" ? ` · ${day.kind?.toUpperCase()}` : ""}</p>
        <h1 className="text-2xl font-semibold tracking-tight">{day.title}</h1>
        <p className="mt-1 text-sm text-muted">{day.lesson}</p>
      </header>
      <Card>
        <H>Today&apos;s load</H>
        <p className="text-sm">{plan.plannedMinutes} min planned · {plan.note}</p>
        {carry.length > 0 && <ul className="mt-2 text-xs text-warn">{carry.map((c, i) => <li key={i}>Carried from Day {c.fromDay} (Block {c.block}): {c.title}</li>)}</ul>}
        <p className="mt-2 text-xs text-muted">A hard problem can take 2–3 hours: finish it. Unfinished blocks are deferred, never lost.</p>
      </Card>
      {day.blocks.map((b) => {
        const st = prog?.blocks[b.block];
        const running = timer?.block === b.block;
        return (
          <Card key={b.block}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium"><span className="font-mono text-accent">{b.block}</span> · {b.title} <span className="text-muted">({b.minutes}m, actual {st?.actualMinutes ?? 0}m)</span></h3>
              <div className="flex gap-2">
                <Btn onClick={() => (running ? stop() : setTimer({ block: b.block, start: nowMs() }))}>{running ? "Stop timer" : "Start timer"}</Btn>
                <Btn variant={st?.status === "done" ? "primary" : "default"} onClick={() => setBlockStatus(cur, b.block, st?.status === "done" ? "todo" : "done")}>{st?.status === "done" ? "Done ✓" : "Mark done"}</Btn>
                <Btn variant="ghost" onClick={() => setBlockStatus(cur, b.block, "deferred")}>{st?.status === "deferred" ? "Deferred" : "Defer"}</Btn>
              </div>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">{b.steps.map((x, i) => <li key={i}>{x}</li>)}</ul>
          </Card>
        );
      })}
      <div className="grid gap-3 md:grid-cols-2">
        <Card><H>Objectives</H><ul className="list-disc pl-5 text-sm">{day.objectives.map((o, i) => <li key={i}>{o}</li>)}</ul></Card>
        <Card><H>Coding task</H><p className="text-sm">{day.codingTask}</p></Card>
        <Card><H>Real-world exercise</H><p className="text-sm">{day.realWorldExercise}</p></Card>
        <Card><H>Revision</H><p className="text-sm">{day.revision}</p></Card>
        <Card><H>Interview questions</H><ul className="list-disc pl-5 text-sm">{day.interviewQuestions.map((o, i) => <li key={i}>{o}</li>)}</ul></Card>
        <Card><H>Docs</H><ul className="space-y-1 text-sm">{day.docs.map((d) => <li key={d.url}><a className="text-accent hover:underline" href={d.url} target="_blank" rel="noreferrer">{d.title}</a></li>)}</ul></Card>
        <Card><H>Completion criteria</H><ul className="list-disc pl-5 text-sm">{day.completionCriteria.map((o, i) => <li key={i}>{o}</li>)}</ul></Card>
        <Card><H>Stuck? Fallback</H><p className="text-sm">{day.fallback}</p></Card>
      </div>
      <Card>
        <H>Notes (saved automatically)</H>
        <textarea aria-label="Day notes" className="h-32 w-full rounded-md border border-line bg-panel2 p-2 text-sm" defaultValue={s.notes[cur] ?? ""} onBlur={(e) => saveNote(cur, e.target.value)} />
      </Card>
      <Btn variant="primary" onClick={finish}>Complete day {cur}</Btn>
      <AnimatePresence>
        {celebrate && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="fixed bottom-6 right-6 max-w-xs rounded-xl border border-accent/40 bg-panel p-4 shadow-xl" role="status">
            <p className="font-mono text-xs text-good">DAY COMPLETE</p>
            <p className="mt-1 text-sm">{celebrate}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

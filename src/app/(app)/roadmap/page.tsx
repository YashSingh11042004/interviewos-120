"use client";
import { CURRICULUM, PHASES } from "@/lib/curriculum";
import { Card } from "@/components/ui";
import { currentDay } from "@/lib/engine/scheduler";
import { useAppState } from "@/lib/store";

export default function Roadmap() {
  const s = useAppState();
  const cur = currentDay(s.progress, CURRICULUM.length);
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">120-Day Roadmap</h1>
      {PHASES.map((p) => (
        <section key={p.id}>
          <h2 className="text-sm font-medium">Phase {p.id}: {p.name} <span className="text-muted">· Days {p.days[0]}–{p.days[1]}</span></h2>
          <p className="mb-2 text-xs text-muted">Deliverable: {p.deliverable}</p>
          <div className="grid gap-1.5 md:grid-cols-2">
            {CURRICULUM.filter((d) => d.phase === p.id).map((d) => {
              const done = s.progress[d.day]?.completed;
              return (
                <Card key={d.day} className={`py-2 ${d.day === cur ? "border-accent" : ""}`}>
                  <span className="font-mono text-xs text-muted">D{d.day}</span> {d.title}
                  {done && <span className="ml-2 text-good">✓</span>}
                  {d.kind && d.kind !== "normal" && <span className="ml-2 font-mono text-[10px] text-warn">{d.kind}</span>}
                </Card>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}

"use client";
import { Btn, Card, H } from "@/components/ui";
import { dayTitle } from "@/lib/actions";
import { dueItems, mastery, review } from "@/lib/engine/spaced-repetition";
import { todayISO, update, useAppState } from "@/lib/store";

export default function Revision() {
  const s = useAppState();
  const today = todayISO();
  const all = Object.values(s.revisions);
  const due = dueItems(all, today);
  const grade = (id: string, correct: boolean, confidence: number) =>
    update((st) => ({ ...st, revisions: { ...st.revisions, [id]: review(st.revisions[id], { correct, confidence, date: todayISO() }) } }));
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Revision Center</h1>
      <Card>
        <H>Due today ({due.length})</H>
        {due.length === 0 && <p className="text-sm text-muted">Nothing due. Completing a day schedules revision at +1, 3, 7, 14, 30 days.</p>}
        {due.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line py-2 first:border-0">
            <span className="text-sm">{dayTitle(Number(i.id.split(":")[1]))} <span className="text-xs text-muted">· lapses {i.lapses}</span></span>
            <span className="flex gap-1.5">
              <Btn onClick={() => grade(i.id, false, 1)}>Forgot</Btn>
              <Btn onClick={() => grade(i.id, true, 3)}>Shaky</Btn>
              <Btn variant="primary" onClick={() => grade(i.id, true, 5)}>Solid</Btn>
            </span>
          </div>
        ))}
      </Card>
      <Card>
        <H>All items</H>
        {all.map((i) => <p key={i.id} className="text-xs text-muted">{dayTitle(Number(i.id.split(":")[1]))} · next {i.nextDue} · mastery {mastery(i)}/4</p>)}
      </Card>
    </div>
  );
}

"use client";
import { CURRICULUM } from "./curriculum";
import { newItem } from "./engine/spaced-repetition";
import type { TaskStatus } from "./engine/scheduler";
import { emptyProgress, todayISO, update, type AppState } from "./store";

type K = "A" | "B" | "C" | "D";

const withProg = (s: AppState, day: number) => s.progress[day] ?? emptyProgress(day);

export const setBlockStatus = (day: number, block: K, status: TaskStatus) =>
  update((s) => {
    const p = withProg(s, day);
    return { ...s, progress: { ...s.progress, [day]: { ...p, blocks: { ...p.blocks, [block]: { ...p.blocks[block], status } } } } };
  });

export const addMinutes = (day: number, block: K, minutes: number) =>
  update((s) => {
    if (!(minutes > 0)) return s;
    const p = withProg(s, day);
    const b = p.blocks[block];
    return {
      ...s,
      progress: { ...s.progress, [day]: { ...p, blocks: { ...p.blocks, [block]: { ...b, actualMinutes: b.actualMinutes + minutes } } } },
      sessions: [...s.sessions, { date: todayISO(), day, block, minutes }],
    };
  });

export const saveNote = (day: number, text: string) => update((s) => ({ ...s, notes: { ...s.notes, [day]: text } }));

/** Completing a day unlocks the next one, defers unfinished blocks (never loses them) and schedules revision. */
export const completeDay = (day: number) =>
  update((s) => {
    const p = withProg(s, day);
    const blocks = { ...p.blocks };
    (Object.keys(blocks) as K[]).forEach((k) => {
      if (blocks[k].status === "todo") blocks[k] = { ...blocks[k], status: "deferred" };
    });
    const id = `day:${day}`;
    const rev = s.revisions[id] ?? newItem(id, todayISO());
    return {
      ...s,
      progress: { ...s.progress, [day]: { ...p, blocks, completed: true, completedAt: todayISO() } },
      revisions: { ...s.revisions, [id]: rev },
    };
  });

export const reopenDay = (day: number) =>
  update((s) => {
    const p = withProg(s, day);
    return { ...s, progress: { ...s.progress, [day]: { ...p, completed: false, completedAt: undefined } } };
  });

export const dayTitle = (day: number) => CURRICULUM.find((d) => d.day === day)?.title ?? `Day ${day}`;

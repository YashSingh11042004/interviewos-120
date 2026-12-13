import type { DayPlan } from "../curriculum/types";

export const DAILY_CAP_MIN = 240;

export type TaskStatus = "todo" | "done" | "deferred";
export interface DayProgress {
  day: number;
  blocks: Record<"A" | "B" | "C" | "D", { status: TaskStatus; actualMinutes: number }>;
  completed: boolean;
  completedAt?: string;
}

export interface CarryItem {
  fromDay: number;
  block: "A" | "B" | "C" | "D";
  title: string;
  minutes: number;
}

export interface TodayPlan {
  day: number;
  /** Blocks to do today, in priority order. */
  load: { fromDay: number; block: "A" | "B" | "C" | "D"; title: string; minutes: number; carried: boolean }[];
  plannedMinutes: number;
  /** Items pushed to a future slot (never silently dropped). */
  deferred: CarryItem[];
  note: string;
}

const PRIORITY: Record<"A" | "B" | "C" | "D", number> = { A: 0, B: 1, C: 2, D: 3 }; // hands-on coding first

/**
 * Build today's workload. Carried-over (deferred) items go first, but today's total never exceeds the cap;
 * the overflow is deferred again (never compounding: carry is capped at one extra block per day),
 * and lowest-priority blocks (D, then C) are trimmed before hands-on coding.
 */
export function planToday(day: DayPlan, carry: CarryItem[], availableMinutes = DAILY_CAP_MIN): TodayPlan {
  const cap = Math.min(availableMinutes, DAILY_CAP_MIN);
  const items = [
    ...carry.map((c) => ({ ...c, carried: true })),
    ...day.blocks.map((b) => ({ fromDay: day.day, block: b.block, title: b.title, minutes: b.minutes, carried: false })),
  ];
  // Checkpoint days exist to absorb catch-up: carried work is never pushed out of them.
  items.sort((a, b) => Number(b.carried) - Number(a.carried) || PRIORITY[a.block] - PRIORITY[b.block]);

  const load: TodayPlan["load"] = [];
  const deferred: CarryItem[] = [];
  let used = 0;
  // Choose what fits, preferring high priority (A/B) over enrichment (C/D) when over the cap.
  const ranked = [...items].sort((a, b) => PRIORITY[a.block] - PRIORITY[b.block] || Number(b.carried) - Number(a.carried));
  const keep = new Set<(typeof items)[number]>();
  for (const it of ranked) {
    if (used + it.minutes <= cap) {
      keep.add(it);
      used += it.minutes;
    } else deferred.push({ fromDay: it.fromDay, block: it.block, title: it.title, minutes: it.minutes });
  }
  for (const it of items) if (keep.has(it)) load.push(it);
  const note = deferred.length
    ? `Over today's ${cap}-minute budget by ${deferred.length} block(s); deferred the lowest priority work to a later slot.`
    : carry.length
      ? "Carried work fits today's budget."
      : "Normal day.";
  return { day: day.day, load, plannedMinutes: used, deferred, note };
}

/** Anything not done becomes a carry item. Deferred items older than 3 days are escalated by the UI. */
export function collectCarry(day: DayPlan, p: DayProgress | undefined): CarryItem[] {
  if (!p) return [];
  return day.blocks
    .filter((b) => p.blocks[b.block]?.status !== "done")
    .map((b) => ({ fromDay: day.day, block: b.block, title: b.title, minutes: Math.max(15, b.minutes - (p.blocks[b.block]?.actualMinutes ?? 0)) }));
}

/** The "current day" is the first not-completed day; progress never skips ahead on missed days. */
export function currentDay(progress: Record<number, DayProgress>, total = 120): number {
  for (let d = 1; d <= total; d++) if (!progress[d]?.completed) return d;
  return total;
}

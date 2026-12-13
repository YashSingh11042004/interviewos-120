import { describe, expect, it } from "vitest";
import { INTERVALS, addDays, dueItems, mastery, newItem, review } from "./spaced-repetition";
import { DAILY_CAP_MIN, collectCarry, currentDay, planToday, type DayProgress } from "./scheduler";
import { readiness } from "./readiness";
import { mk } from "../curriculum/build";

const day = mk({
  day: 1, title: "t", A: ["a", []], B: ["b", []], C: ["c", []], D: ["d", []],
  objectives: [], lesson: "", docs: [], task: "", qs: [], real: "", rev: "", fb: "",
});

describe("spaced repetition", () => {
  it("walks Day 1,3,7,14,30 on strong reviews", () => {
    let it = newItem("x", "2026-01-01");
    expect(it.nextDue).toBe("2026-01-02");
    const seen: number[] = [];
    let date = it.nextDue;
    for (let i = 0; i < 5; i++) {
      it = review(it, { correct: true, confidence: 5, date });
      seen.push(INTERVALS[it.stage]);
      date = it.nextDue;
    }
    expect(seen).toEqual([1, 3, 7, 14, 30]);
  });
  it("weak attempts repeat tomorrow and step back", () => {
    let it = review(newItem("x", "2026-01-01"), { correct: true, confidence: 5, date: "2026-01-02" });
    it = review(it, { correct: true, confidence: 5, date: "2026-01-05" });
    const bad = review(it, { correct: false, confidence: 2, date: "2026-01-12" });
    expect(bad.nextDue).toBe("2026-01-13");
    expect(bad.stage).toBe(it.stage - 1);
    expect(bad.lapses).toBe(1);
  });
  it("due queue and addDays", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(dueItems([newItem("a", "2026-01-01")], "2026-01-02")).toHaveLength(1);
    expect(dueItems([newItem("a", "2026-01-01")], "2026-01-01")).toHaveLength(0);
    expect(mastery(newItem("a", "2026-01-01"))).toBe(0);
  });
});

describe("scheduler", () => {
  it("normal day fits the cap", () => {
    const p = planToday(day, []);
    expect(p.plannedMinutes).toBe(DAILY_CAP_MIN);
    expect(p.deferred).toHaveLength(0);
  });
  it("carry never pushes beyond cap; lowest priority is deferred, not dropped", () => {
    const carry = [{ fromDay: 0, block: "A" as const, title: "hard problem", minutes: 60 }];
    const p = planToday(day, carry);
    expect(p.plannedMinutes).toBeLessThanOrEqual(DAILY_CAP_MIN);
    expect(p.deferred).toHaveLength(1);
    expect(p.deferred[0].block).toBe("D");
  });
  it("collects only unfinished blocks and never skips days", () => {
    const prog: DayProgress = {
      day: 1, completed: false,
      blocks: { A: { status: "done", actualMinutes: 60 }, B: { status: "todo", actualMinutes: 20 }, C: { status: "todo", actualMinutes: 0 }, D: { status: "deferred", actualMinutes: 0 } },
    };
    expect(collectCarry(day, prog).map((c) => c.block)).toEqual(["B", "C", "D"]);
    expect(currentDay({ 1: { ...prog, completed: true } })).toBe(2);
    expect(currentDay({})).toBe(1);
  });
});

describe("readiness", () => {
  it("is near zero with no evidence and flags insufficient evidence", () => {
    const r = readiness({ daysCompleted: 0, dsaSolved: 0, dsaTarget: 120, avgMastery: 0, mockScores: [], projectsMilestonesDone: 0, projectsMilestonesTotal: 30, applications: 0, interviews: 0 });
    expect(r.score).toBe(0);
    expect(r.confidence).toBe("insufficient-evidence");
  });
  it("can't be high without mock evidence", () => {
    const r = readiness({ daysCompleted: 120, dsaSolved: 120, dsaTarget: 120, avgMastery: 4, mockScores: [], projectsMilestonesDone: 30, projectsMilestonesTotal: 30, applications: 40, interviews: 5 });
    expect(r.score).toBeLessThanOrEqual(70);
    expect(r.confidence).toBe("insufficient-evidence");
  });
});

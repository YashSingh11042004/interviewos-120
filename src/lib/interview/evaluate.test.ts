import { describe, expect, it } from "vitest";
import { evaluate, DIMENSIONS, type SelfRatings } from "./evaluate";
import { QUESTIONS, CATEGORIES } from "./questions";

const full = Object.fromEntries(DIMENSIONS.map((d) => [d, 5])) as SelfRatings;
const zero = Object.fromEntries(DIMENSIONS.map((d) => [d, 0])) as SelfRatings;
const q = QUESTIONS.find((x) => x.id === "dsa-1")!;

describe("question bank", () => {
  it("has ~90 questions across all 15 categories", () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(85);
    for (const c of CATEGORIES) expect(QUESTIONS.some((x) => x.category === c)).toBe(true);
    expect(new Set(QUESTIONS.map((x) => x.id)).size).toBe(QUESTIONS.length);
    for (const x of QUESTIONS) {
      expect(x.followUps.length).toBeGreaterThan(0);
      expect(x.concepts.length).toBeGreaterThan(0);
      expect(x.outline.length).toBeGreaterThan(0);
    }
  });
});

describe("evaluate", () => {
  it("is deterministic", () => {
    const a = "Use a hash map to store complement values in one pass, O(n) time.";
    expect(evaluate(q, a, full)).toEqual(evaluate(q, a, full));
  });

  it("does not inflate empty answers even with max self-rating", () => {
    const r = evaluate(q, "", full);
    expect(r.overall).toBe(0);
    expect(Math.max(...Object.values(r.dims))).toBe(0);
  });

  it("caps very short answers at 1 per dimension", () => {
    const r = evaluate(q, "hash map O(n)", full);
    expect(Math.max(...Object.values(r.dims))).toBeLessThanOrEqual(1);
    expect(r.capReason).toBeTruthy();
  });

  it("caps low-coverage long answers", () => {
    const filler = "this is a long answer about something unrelated to the actual topic ".repeat(10);
    const r = evaluate(q, filler, full);
    expect(r.coverage).toBeLessThan(0.25);
    expect(Math.max(...Object.values(r.dims))).toBeLessThanOrEqual(2);
    expect(r.missing.length).toBe(q.concepts.length);
  });

  it("reports missing concepts and a suggested revision", () => {
    const r = evaluate(q, "I would use a hash map for lookups.", zero);
    expect(r.covered).toContain("hash map");
    expect(r.missing).toContain("two pointers");
    expect(r.revision.join(" ")).toMatch(/Revise these concepts/);
  });

  it("rewards good coverage but never exceeds 5 or 100", () => {
    const good =
      "Brute force uses nested loops which is quadratic O(n^2). Better: one pass with a hash map storing each value's index and checking whether the complement (target minus current) was seen. That is O(n) time and O(n) space. " +
      "Edge cases: duplicates and empty input. Trade-off versus sorting with two pointers, which uses O(1) space but loses original indices. In practice I would test with duplicates and measure. ".repeat(2);
    const r = evaluate(q, good, full);
    expect(r.coverage).toBe(1);
    expect(r.overall).toBeGreaterThan(70);
    expect(r.overall).toBeLessThanOrEqual(100);
    for (const d of DIMENSIONS) expect(r.dims[d]).toBeLessThanOrEqual(5);
  });

  it("self-rating alone cannot beat content: low coverage + 5 self < high coverage + 0 self cap", () => {
    const low = evaluate(q, "hash map ".repeat(30), full);
    expect(low.overall).toBeLessThan(60);
  });

  it("requires evidence for complexity/edge/trade-off dimensions", () => {
    const text = "Use a hash map with a complement lookup in one pass, brute force nested loops, two pointers if sorted, linear scan over the dictionary storing values as we go along the array of numbers given";
    const r = evaluate(q, text.replace(/linear|scan/g, "walk"), full);
    expect(r.dims["edge cases"]).toBeLessThanOrEqual(2.5);
    expect(r.dims["trade-offs"]).toBeLessThanOrEqual(2.5);
  });
});

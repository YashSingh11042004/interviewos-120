import { describe, expect, it } from "vitest";
import { CURRICULUM } from "./index";

describe("curriculum", () => {
  it("has 120 consecutive days with 4 blocks each", () => {
    expect(CURRICULUM).toHaveLength(120);
    CURRICULUM.forEach((d, i) => {
      expect(d.day).toBe(i + 1);
      expect(d.blocks).toHaveLength(4);
      expect(d.interviewQuestions.length).toBeGreaterThan(0);
      expect(d.fallback.length).toBeGreaterThan(5);
    });
  });
  it("contains no YouTube links", () => {
    expect(JSON.stringify(CURRICULUM)).not.toMatch(/youtube|youtu\.be/);
  });
});

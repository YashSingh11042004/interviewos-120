import type { Question } from "./questions";

export const DIMENSIONS = [
  "correctness", "problem-solving", "complexity analysis", "communication",
  "engineering judgment", "edge cases", "trade-offs",
] as const;
export type Dimension = (typeof DIMENSIONS)[number];
export type SelfRatings = Record<Dimension, number>; // each 0-5

export interface Evaluation {
  dims: Record<Dimension, number>; // 0-5, steps of 0.5
  overall: number; // 0-100
  coverage: number; // 0-1
  covered: string[];
  missing: string[];
  wordCount: number;
  cap: number; // global cap applied (0-5)
  capReason: string | null;
  feedback: string[];
  revision: string[];
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : lo));
const half = (n: number) => Math.round(n * 2) / 2;

export function wordCount(text: string): number {
  return (text.trim().match(/\S+/g) ?? []).length;
}

function esc(s: string) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

/** True if term appears starting at a word boundary (so "dp" does not match "update"). */
export function hasTerm(haystack: string, term: string): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return false;
  return new RegExp(`(?<![a-z0-9])${esc(t)}`, "i").test(haystack);
}

/** Dimension-specific evidence the answer must show to earn more than the cap. */
const EVIDENCE: Partial<Record<Dimension, { re: RegExp; cap: number; hint: string }>> = {
  "complexity analysis": {
    re: /o\([^)]+\)|complexity|big-?o|latency|throughput|scal|linear|quadratic|logarithm|memory|cost/i,
    cap: 2.5, hint: "State time/space complexity or latency/cost/scale characteristics explicitly.",
  },
  "edge cases": {
    re: /edge|empty|null|none|duplicate|overflow|negative|fail|error|timeout|retry|invalid|corner|race|large|zero/i,
    cap: 2.5, hint: "Name specific edge cases and failure modes (empty input, duplicates, timeouts, retries).",
  },
  "trade-offs": {
    re: /trade-?off|versus|\bvs\b|alternativ|however|instead|downside|drawback|at the cost|pros|cons|whereas|compared/i,
    cap: 2.5, hint: "Compare alternatives and state the downside of your chosen approach.",
  },
  "engineering judgment": {
    re: /because|so that|in practice|production|monitor|test|measure|decid|prefer|choose|chose|requirement|constraint/i,
    cap: 3, hint: "Justify decisions with requirements, measurements, testing or production concerns.",
  },
};

/**
 * Deterministic, free scoring. Never inflates:
 *  - dimension = 40% self-rating + 60% keyword-coverage-derived score
 *  - dimension <= (coverage*5 + 1.5)  (cannot beat what the content supports)
 *  - global caps for very short answers and low coverage
 *  - dimension-specific evidence caps (complexity, edge cases, trade-offs, judgment)
 */
export function evaluate(question: Question, answer: string, self: Partial<SelfRatings> = {}): Evaluation {
  const text = answer.toLowerCase();
  const wc = wordCount(answer);

  const covered: string[] = [];
  const missing: string[] = [];
  for (const c of question.concepts) {
    (c.any.some((s) => hasTerm(text, s)) ? covered : missing).push(c.name);
  }
  const total = question.concepts.length || 1;
  const coverage = covered.length / total;

  // Global cap
  let cap = 5;
  let capReason: string | null = null;
  const apply = (c: number, reason: string) => { if (c < cap) { cap = c; capReason = reason; } };
  if (wc === 0) apply(0, "No answer was written.");
  else if (wc < 15) apply(1, "Answer is far too short to demonstrate understanding.");
  else if (wc < 40) apply(2, "Answer is very short; develop your reasoning.");
  else if (wc < 80) apply(3.5, "Answer is brief; add depth and examples.");
  if (coverage < 0.25) apply(2, "Few of the key concepts were covered.");
  else if (coverage < 0.5) apply(3, "Under half of the key concepts were covered.");
  else if (coverage < 0.75) apply(4, "Several key concepts are still missing.");

  const dims = {} as Record<Dimension, number>;
  const hints: string[] = [];
  for (const d of DIMENSIONS) {
    const s = clamp(self[d] ?? 0, 0, 5);
    const content = coverage * 5;
    let v = 0.4 * s + 0.6 * content;
    v = Math.min(v, coverage * 5 + 1.5, cap);
    const ev = EVIDENCE[d];
    if (ev && !ev.re.test(answer)) {
      if (v > ev.cap) hints.push(ev.hint);
      v = Math.min(v, ev.cap);
    }
    dims[d] = clamp(half(v), 0, 5);
  }
  const avg = DIMENSIONS.reduce((a, d) => a + dims[d], 0) / DIMENSIONS.length;
  const overall = Math.round((avg / 5) * 100);

  const feedback: string[] = [];
  if (capReason) feedback.push(capReason);
  feedback.push(`Covered ${covered.length}/${question.concepts.length} key concepts (${Math.round(coverage * 100)}%).`);
  const overrated = DIMENSIONS.filter((d) => (self[d] ?? 0) - dims[d] >= 1.5);
  if (overrated.length) feedback.push(`Your self-rating was higher than the evidence for: ${overrated.join(", ")}.`);
  feedback.push(...Array.from(new Set(hints)));

  const revision: string[] = [];
  if (missing.length) revision.push(`Revise these concepts: ${missing.join(", ")}.`);
  revision.push(...question.outline.slice(0, 3).map((o) => `Model outline: ${o}`));

  return { dims, overall, coverage, covered, missing, wordCount: wc, cap, capReason, feedback, revision };
}

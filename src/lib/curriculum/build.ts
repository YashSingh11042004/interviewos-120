import type { BlockPlan, DayPlan, Difficulty, DocLink } from "./types";

type B = [title: string, steps: string[]];

export interface DayInput {
  day: number;
  title: string;
  /** Block A (DSA/problem-solving), B (Python/SQL/backend), C (AI engineering), D (projects/revision/interview/applications) */
  A: B;
  B: B;
  C: B;
  D: B;
  objectives: string[];
  lesson: string;
  docs: DocLink[];
  task: string;
  qs: string[];
  real: string;
  rev: string;
  fb: string;
  diff?: Difficulty;
  kind?: DayPlan["kind"];
  /** Extra completion criteria beyond the defaults. */
  done?: string[];
}

const phaseOf = (d: number): DayPlan["phase"] => (d <= 20 ? 1 : d <= 40 ? 2 : d <= 60 ? 3 : d <= 80 ? 4 : d <= 100 ? 5 : 6);

export function mk(i: DayInput): DayPlan {
  const blocks: BlockPlan[] = (["A", "B", "C", "D"] as const).map((k) => ({
    block: k,
    title: i[k][0],
    steps: i[k][1],
    minutes: 60,
    // Block D enrichment is the first thing dropped on a long day; hands-on A/B/C stay.
    optional: false,
  }));
  return {
    day: i.day,
    phase: phaseOf(i.day),
    title: i.title,
    objectives: i.objectives,
    lesson: i.lesson,
    docs: i.docs,
    codingTask: i.task,
    interviewQuestions: i.qs,
    realWorldExercise: i.real,
    revision: i.rev,
    completionCriteria: [
      ...(i.done ?? []),
      "You can explain the core idea aloud without notes in under 2 minutes",
      "The coding task passes your own tests, including at least 2 edge cases",
      "Notes saved with one mistake you made and what fixed it",
    ],
    estimatedMinutes: 240,
    difficulty: i.diff ?? "medium",
    fallback: i.fb,
    blocks,
    kind: i.kind ?? "normal",
  };
}

export type Block = "A" | "B" | "C" | "D";
export type Difficulty = "easy" | "medium" | "hard";

export interface DocLink {
  title: string;
  /** Official documentation URL only. Video links live in the verified video library. */
  url: string;
}

export interface BlockPlan {
  block: Block;
  /** Short title of what the learner does in this 60-minute block. */
  title: string;
  /** Concrete steps, hands-on first. */
  steps: string[];
  minutes: number;
  /** Optional blocks are dropped first when the day runs long. */
  optional?: boolean;
}

export interface DayPlan {
  day: number; // 1..120
  phase: 1 | 2 | 3 | 4 | 5 | 6;
  title: string;
  objectives: string[];
  lesson: string; // one focused lesson summary
  docs: DocLink[];
  codingTask: string; // practical coding task
  interviewQuestions: string[];
  realWorldExercise: string;
  revision: string;
  completionCriteria: string[];
  estimatedMinutes: number;
  difficulty: Difficulty;
  fallback: string;
  blocks: BlockPlan[];
  /** Weekly checkpoint / catch-up days carry reduced new content. */
  kind?: "normal" | "checkpoint" | "project" | "mock";
}

export const PHASES = [
  { id: 1, name: "Strong Foundations", days: [1, 20], deliverable: "Python + FastAPI app with DB, tests, API docs" },
  { id: 2, name: "Data Structures + Backend Engineering", days: [21, 40], deliverable: "Production-style backend API (PostgreSQL, auth, tests, pagination, caching, logging)" },
  { id: 3, name: "Professional AI Engineering", days: [41, 60], deliverable: "Enterprise document intelligence + RAG platform" },
  { id: 4, name: "Agentic AI + Production Systems", days: [61, 80], deliverable: "Agentic automation platform with approvals, logging, evaluation, deployment" },
  { id: 5, name: "System Design + Interview Readiness", days: [81, 100], deliverable: "System design portfolio + mock interview scores" },
  { id: 6, name: "Final Interview Sprint", days: [101, 120], deliverable: "Portfolio, resume, repeatable application workflow" },
] as const;

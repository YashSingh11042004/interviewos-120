export interface Evidence {
  daysCompleted: number;
  dsaSolved: number;
  dsaTarget: number;
  /** average mastery 0..4 across revision items with attempts */
  avgMastery: number;
  mockScores: number[]; // 0..100, chronological
  projectsMilestonesDone: number;
  projectsMilestonesTotal: number;
  applications: number;
  interviews: number;
}

export interface Readiness {
  score: number; // 0..100
  confidence: "insufficient-evidence" | "low" | "moderate";
  parts: { label: string; value: number; weight: number }[];
  caveat: string;
}

const clamp = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Evidence-based score. Components are only counted from recorded activity.
 * Mock interviews carry the largest weight, and with fewer than 3 mocks the score is flagged as insufficient evidence.
 */
export function readiness(e: Evidence): Readiness {
  const recentMocks = e.mockScores.slice(-3);
  const mock = recentMocks.length ? recentMocks.reduce((a, b) => a + b, 0) / recentMocks.length / 100 : 0;
  const parts = [
    { label: "Plan completion", value: clamp(e.daysCompleted / 120), weight: 0.1 },
    { label: "DSA solved", value: clamp(e.dsaSolved / Math.max(1, e.dsaTarget)), weight: 0.2 },
    { label: "Retention (mastery)", value: clamp(e.avgMastery / 4), weight: 0.2 },
    { label: "Mock interviews", value: mock, weight: 0.3 },
    { label: "Projects", value: clamp(e.projectsMilestonesDone / Math.max(1, e.projectsMilestonesTotal)), weight: 0.15 },
    { label: "Job-search activity", value: clamp(e.applications / 40), weight: 0.05 },
  ];
  const score = Math.round(parts.reduce((s, p) => s + p.value * p.weight, 0) * 100);
  const confidence = e.mockScores.length < 3 ? "insufficient-evidence" : e.mockScores.length < 6 ? "low" : "moderate";
  return {
    score,
    confidence,
    parts,
    caveat:
      confidence === "insufficient-evidence"
        ? "Fewer than 3 mock interviews recorded. This score reflects preparation activity, not demonstrated interview ability."
        : "A readiness score is a preparation signal. It does not predict interview or hiring outcomes.",
  };
}

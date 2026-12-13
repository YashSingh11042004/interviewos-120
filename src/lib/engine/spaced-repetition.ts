/** Default review intervals in days: Day 1, 3, 7, 14, 30. */
export const INTERVALS = [1, 3, 7, 14, 30] as const;

export interface RevisionItem {
  id: string;
  /** index into INTERVALS of the review that was just completed; -1 = never reviewed */
  stage: number;
  lastAttempt?: string; // ISO date (yyyy-mm-dd)
  nextDue: string;
  attempts: number;
  correctStreak: number;
  lapses: number;
  confidence: number; // 1..5 on last attempt
  minutesTaken?: number;
}

export interface Attempt {
  correct: boolean;
  confidence: number; // 1..5
  minutes?: number;
  date: string; // yyyy-mm-dd
}

export const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export function newItem(id: string, today: string): RevisionItem {
  return { id, stage: -1, nextDue: addDays(today, INTERVALS[0]), attempts: 0, correctStreak: 0, lapses: 0, confidence: 0 };
}

/**
 * Advance the schedule. A wrong answer or low confidence is treated as weak:
 * the item steps back (not to zero) and is reviewed again soon, so weak items repeat more often.
 */
export function review(item: RevisionItem, a: Attempt): RevisionItem {
  const weak = !a.correct || a.confidence <= 2;
  let stage: number;
  let next: number;
  if (weak) {
    stage = Math.max(-1, item.stage - 1);
    next = 1;
  } else if (a.confidence === 3) {
    stage = item.stage; // solved but shaky: repeat same interval
    next = INTERVALS[Math.max(0, stage)] ?? 1;
  } else {
    stage = Math.min(INTERVALS.length - 1, item.stage + 1);
    next = INTERVALS[stage];
  }
  return {
    ...item,
    stage,
    lastAttempt: a.date,
    nextDue: addDays(a.date, next),
    attempts: item.attempts + 1,
    correctStreak: a.correct ? item.correctStreak + 1 : 0,
    lapses: item.lapses + (weak ? 1 : 0),
    confidence: a.confidence,
    minutesTaken: a.minutes ?? item.minutesTaken,
  };
}

export const dueItems = (items: RevisionItem[], today: string) =>
  items.filter((i) => i.nextDue <= today).sort((a, b) => a.nextDue.localeCompare(b.nextDue) || b.lapses - a.lapses);

/** 0..4 mastery from evidence. */
export function mastery(i: RevisionItem): 0 | 1 | 2 | 3 | 4 {
  if (i.attempts === 0) return 0;
  if (i.lapses > i.correctStreak) return 1;
  if (i.stage >= 4 && i.confidence >= 4) return 4;
  if (i.stage >= 2) return 3;
  return 2;
}

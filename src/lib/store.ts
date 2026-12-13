"use client";
import { useSyncExternalStore } from "react";
import type { DayProgress } from "./engine/scheduler";
import type { RevisionItem } from "./engine/spaced-repetition";

export interface Session { date: string; day: number; block: "A" | "B" | "C" | "D"; minutes: number }
export interface AppState {
  version: 1;
  startDate: string;
  progress: Record<number, DayProgress>;
  notes: Record<number, string>;
  sessions: Session[];
  revisions: Record<string, RevisionItem>;
}

export const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const KEY = "interviewos120:v1";
const fresh = (): AppState => ({ version: 1, startDate: todayISO(), progress: {}, notes: {}, sessions: [], revisions: {} });

let state: AppState = fresh();
let loaded = false;
const listeners = new Set<() => void>();
const SERVER = fresh();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed?.version === 1) state = parsed;
    }
  } catch {
    /* corrupted storage: start fresh rather than crash */
  }
}

export function update(fn: (s: AppState) => AppState) {
  load();
  state = fn(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* quota exceeded: keep in-memory state */
  }
  listeners.forEach((l) => l());
}

export function useAppState(): AppState {
  return useSyncExternalStore(
    (cb) => {
      load();
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => {
      load();
      return state;
    },
    () => SERVER,
  );
}

export const emptyProgress = (day: number): DayProgress => ({
  day,
  completed: false,
  blocks: {
    A: { status: "todo", actualMinutes: 0 },
    B: { status: "todo", actualMinutes: 0 },
    C: { status: "todo", actualMinutes: 0 },
    D: { status: "todo", actualMinutes: 0 },
  },
});

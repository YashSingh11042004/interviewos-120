"use client";
import { useCallback, useSyncExternalStore } from "react";

const listeners = new Map<string, Set<() => void>>();
const cache = new Map<string, { raw: string | null; val: unknown }>();

function read<T>(key: string, init: T): T {
  if (typeof window === "undefined") return init;
  const raw = localStorage.getItem(key);
  const c = cache.get(key);
  if (c && c.raw === raw) return c.val as T;
  let val: T = init;
  try { if (raw) val = JSON.parse(raw) as T; } catch { /* corrupted: use init */ }
  cache.set(key, { raw, val });
  return val;
}

/** Persistent JSON state in localStorage. `init` must be a stable (module-level) constant. */
export function useLocal<T>(key: string, init: T): [T, (fn: (prev: T) => T) => void] {
  const k = `interviewos120:${key}`;
  const value = useSyncExternalStore(
    (cb) => { let s = listeners.get(k); if (!s) listeners.set(k, (s = new Set())); s.add(cb); return () => s!.delete(cb); },
    () => read(k, init),
    () => init,
  );
  const set = useCallback((fn: (prev: T) => T) => {
    const next = fn(read(k, init));
    localStorage.setItem(k, JSON.stringify(next));
    listeners.get(k)?.forEach((l) => l());
  }, [k, init]);
  return [value, set];
}

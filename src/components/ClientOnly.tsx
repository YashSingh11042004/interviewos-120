"use client";
import { useSyncExternalStore } from "react";

const sub = () => () => {};
/** Data lives in the browser (localStorage), so render only after hydration. */
export function ClientOnly({ children }: { children: React.ReactNode }) {
  const mounted = useSyncExternalStore(sub, () => true, () => false);
  return mounted ? <>{children}</> : <p className="p-6 text-sm text-muted">Loading…</p>;
}

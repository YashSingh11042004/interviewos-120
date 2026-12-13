"use client";
import { useEffect, useMemo, useState } from "react";
import { useLocal } from "@/lib/useLocal";
import { useAppState, todayISO } from "@/lib/store";
import { computeDue, REMINDERS_INIT, REMINDERS_KEY, type ReminderSettings } from "@/lib/reminders";
import { JOBS_KEY, type Job } from "@/lib/jobs/types";

const JOBS_INIT: Job[] = [];

/** Due items, re-evaluated every 30s while the app is open. */
export function useDue() {
  const [settings] = useLocal<ReminderSettings>(REMINDERS_KEY, REMINDERS_INIT);
  const [jobs] = useLocal<Job[]>(JOBS_KEY, JOBS_INIT);
  const st = useAppState();
  const [clock, setClock] = useState<{ today: string; hhmm: string } | null>(null);
  useEffect(() => {
    const tick = () => setClock({ today: todayISO(), hhmm: new Date().toTimeString().slice(0, 5) });
    const t0 = setTimeout(tick, 0);
    const id = setInterval(tick, 30000);
    return () => { clearTimeout(t0); clearInterval(id); };
  }, []);
  const due = useMemo(() => {
    if (!clock) return [];
    const todays = st.sessions.some((x) => x.date === clock.today);
    return computeDue(settings, st.revisions, jobs, clock.today, clock.hhmm, todays);
  }, [clock, settings, st, jobs]);
  return { due, today: clock?.today ?? null, settings };
}

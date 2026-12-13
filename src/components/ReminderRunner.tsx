"use client";
import { useEffect } from "react";
import { useDue } from "./useDue";
import { notify, shouldFire } from "@/lib/reminders";

/** Fires browser notifications (opt-in) for due items while the app is open. */
export function ReminderRunner() {
  const { due, today, settings } = useDue();
  useEffect(() => {
    if (!settings.enabled || !today) return;
    due.forEach((d) => { if (shouldFire(d.id, today)) notify(d.text); });
  }, [due, today, settings.enabled]);
  return null;
}

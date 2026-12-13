"use client";
import { useState } from "react";
import { Card, H } from "@/components/ui";
import { useLocal } from "@/lib/useLocal";
import { notificationsSupported, REMINDERS_INIT, REMINDERS_KEY, requestPermission, type ReminderSettings } from "@/lib/reminders";

export function RemindersCard() {
  const [s, setS] = useLocal<ReminderSettings>(REMINDERS_KEY, REMINDERS_INIT);
  const [msg, setMsg] = useState("");
  const patch = (p: Partial<ReminderSettings>) => setS((prev) => ({ ...prev, ...p }));
  const toggle = async (on: boolean) => {
    if (on) {
      const r = await requestPermission();
      if (r !== "granted") setMsg(r === "unsupported" ? "Browser notifications are unsupported here; the in-app banner still works." : "Notification permission not granted; the in-app banner still works.");
      else setMsg("");
    }
    patch({ enabled: on });
  };
  return (
    <Card>
      <H>Reminders</H>
      <div className="space-y-2 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={s.enabled} onChange={(e) => void toggle(e.target.checked)} />Browser notifications and daily study reminder{!notificationsSupported() && " (unsupported)"}</label>
        <label className="flex items-center gap-2">Study time <input type="time" value={s.studyTime} onChange={(e) => e.target.value && patch({ studyTime: e.target.value })} className="rounded-md border border-line bg-panel2 p-1.5" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={s.revision} onChange={(e) => patch({ revision: e.target.checked })} />Revision due</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={s.followUp} onChange={(e) => patch({ followUp: e.target.checked })} />Job follow-up due</label>
      </div>
      <p className="mt-2 text-xs text-muted">Evaluated only while the app is open in a tab; no server push.</p>
      {msg && <p role="status" className="mt-1 text-xs text-muted">{msg}</p>}
    </Card>
  );
}

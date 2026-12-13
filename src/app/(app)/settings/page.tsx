"use client";
import { useRef, useState } from "react";
import { Btn, Card, H } from "@/components/ui";
import { RemindersCard } from "@/components/RemindersCard";
import { CloudSyncCard } from "@/components/CloudSyncCard";
import { todayISO, update } from "@/lib/store";
import { useAppState } from "@/lib/store";

const PREFIX = "interviewos120:";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

export default function Settings() {
  const s = useAppState();
  const [msg, setMsg] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const exportAll = () => {
    const data: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) data[k] = localStorage.getItem(k) ?? "";
    }
    download(`interviewos120-backup-${todayISO()}.json`, JSON.stringify({ app: "interviewos120", exported: todayISO(), data }, null, 2));
    setMsg(`Exported ${Object.keys(data).length} keys.`);
  };

  const importAll = async (f: File) => {
    try {
      const parsed = JSON.parse(await f.text()) as { app?: string; data?: Record<string, unknown> };
      if (parsed.app !== "interviewos120" || !parsed.data || typeof parsed.data !== "object") throw new Error("Not an InterviewOS backup file");
      const entries = Object.entries(parsed.data).filter(([k, v]) => k.startsWith(PREFIX) && typeof v === "string");
      if (!window.confirm(`Import ${entries.length} keys? This overwrites current data and reloads the page.`)) return;
      entries.forEach(([k, v]) => localStorage.setItem(k, v as string));
      window.location.reload();
    } catch (e) {
      setMsg(`Import failed: ${e instanceof Error ? e.message : "invalid file"}`);
    }
  };

  const reset = () => {
    if (!window.confirm("Delete ALL InterviewOS data in this browser? Export a backup first. This cannot be undone.")) return;
    Object.keys(localStorage).filter((k) => k.startsWith(PREFIX)).forEach((k) => localStorage.removeItem(k));
    window.location.reload();
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
      <Card>
        <H>Start date</H>
        <label className="flex items-center gap-3 text-sm">
          Plan start
          <input type="date" value={s.startDate} max="9999-12-31" onChange={(e) => e.target.value && update((st) => ({ ...st, startDate: e.target.value }))} className="rounded-md border border-line bg-panel2 p-1.5" />
        </label>
      </Card>
      <Card>
        <H>Backup</H>
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" onClick={exportAll}>Export all data (JSON)</Btn>
          <Btn onClick={() => file.current?.click()}>Import from JSON</Btn>
          <input ref={file} type="file" accept="application/json,.json" className="hidden" aria-label="Import backup file" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importAll(f); e.target.value = ""; }} />
        </div>
        {msg && <p role="status" className="mt-2 text-xs text-muted">{msg}</p>}
      </Card>
      <RemindersCard />
      <CloudSyncCard />
      <Card>
        <H>Privacy</H>
        <p className="text-sm text-muted">All data is stored in this browser&apos;s localStorage. Nothing is sent to any server unless you configure and use optional Cloud sync; there are no analytics. Clearing browser data or switching browsers loses it, so export backups regularly.</p>
      </Card>
      <Card className="border-bad/40">
        <H>Danger zone</H>
        <Btn onClick={reset} className="!border-bad/50 text-bad">Reset all data</Btn>
      </Card>
    </div>
  );
}

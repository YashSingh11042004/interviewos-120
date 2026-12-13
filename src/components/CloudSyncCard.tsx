"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Btn, Card, H } from "@/components/ui";
import { getSupabase } from "@/lib/supabase/client";

const PREFIX = "interviewos120:";

export function CloudSyncCard() {
  const sb = getSupabase();
  const [email, setEmail] = useState<string | null>(null);
  const [uid, setUid] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!sb) return;
    void sb.auth.getUser().then(({ data }) => { setEmail(data.user?.email ?? null); setUid(data.user?.id ?? null); });
  }, [sb]);

  if (!sb) return (
    <Card><H>Cloud sync</H><p className="text-sm text-muted">Not configured. Optional: set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (see README). Local data is unaffected.</p></Card>
  );

  const push = async () => {
    if (!uid || !window.confirm("Overwrite your cloud copy with this browser's data?")) return;
    setBusy(true);
    const data: Record<string, string> = {};
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) data[k] = localStorage.getItem(k) ?? "";
    }
    const { error } = await sb.from("user_state").upsert({ user_id: uid, data, updated_at: new Date().toISOString() });
    setBusy(false);
    setMsg(error ? `Push failed: ${error.message}` : `Pushed ${Object.keys(data).length} keys.`);
  };
  const pull = async () => {
    if (!uid) return;
    setBusy(true);
    const { data: row, error } = await sb.from("user_state").select("data, updated_at").eq("user_id", uid).maybeSingle();
    setBusy(false);
    if (error) return setMsg(`Pull failed: ${error.message}`);
    if (!row) return setMsg("No cloud data yet. Push first.");
    const entries = Object.entries(row.data as Record<string, unknown>).filter(([k, v]) => k.startsWith(PREFIX) && typeof v === "string");
    if (!window.confirm(`Replace local data with ${entries.length} keys from the cloud (saved ${row.updated_at})? Reloads the page.`)) return;
    entries.forEach(([k, v]) => localStorage.setItem(k, v as string));
    window.location.reload();
  };

  return (
    <Card>
      <H>Cloud sync</H>
      {email ? <p className="mb-2 text-sm">Signed in as {email}</p> : <p className="mb-2 text-sm text-muted">Not signed in. <Link href="/login" className="underline">Sign in</Link></p>}
      <div className="flex flex-wrap gap-2">
        <Btn disabled={!uid || busy} onClick={push}>Push local data to cloud</Btn>
        <Btn disabled={!uid || busy} onClick={pull}>Pull from cloud</Btn>
        {email && <Btn disabled={busy} onClick={() => void sb.auth.signOut().then(() => { setEmail(null); setUid(null); })}>Sign out</Btn>}
      </div>
      <p className="mt-2 text-xs text-muted">You choose the direction; data is never merged automatically.</p>
      {msg && <p role="status" className="mt-2 text-xs text-muted">{msg}</p>}
    </Card>
  );
}

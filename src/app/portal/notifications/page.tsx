"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Btn, Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { listNotifications, markAllNotificationsRead, markNotificationRead } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";
import type { Notification, Role } from "@/lib/hiring/types";

const ALL: Role[] = ["candidate", "hr", "admin"];

export default function NotificationsPage() {
  return <RoleGate allow={ALL}><Inner /></RoleGate>;
}

function Inner() {
  const s = usePortalSession();
  const [rows, setRows] = useState<Notification[] | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => {
    if (!s.userId) return;
    listNotifications(s.userId, 100)
      .then((r) => { setRows(r); setErr(""); })
      .catch((e: Error) => setErr(e.message));
  }, [s.userId]);

  useEffect(() => {
    if (!s.userId) return;
    let alive = true;
    listNotifications(s.userId, 100)
      .then((r) => { if (alive) { setRows(r); setErr(""); } })
      .catch((e: Error) => { if (alive) setErr(e.message); });
    return () => { alive = false; };
  }, [s.userId]);

  const markOne = async (n: Notification) => {
    if (n.read_at) return;
    await markNotificationRead(n.id).catch((e: Error) => setErr(e.message));
    void load();
  };
  const markAll = async () => {
    if (!s.userId) return;
    await markAllNotificationsRead(s.userId).catch((e: Error) => setErr(e.message));
    void load();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Notifications</h1>
        <Btn onClick={markAll} disabled={!rows?.some((r) => !r.read_at)}>Mark all read</Btn>
      </div>
      {err && <p role="alert" className="text-sm text-bad">{err}</p>}
      {rows === null ? <p className="text-sm text-muted">Loading…</p> : rows.length === 0 ? (
        <Card><p className="text-sm text-muted">Nothing yet.</p></Card>
      ) : (
        <Card className="divide-y divide-line p-0">
          {rows.map((n) => (
            <div key={n.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
              <div>
                <div className={`text-sm ${n.read_at ? "text-muted" : "font-semibold"}`}>{n.title}</div>
                {n.body && <div className="mt-0.5 text-xs text-muted">{n.body}</div>}
                <div className="mt-1 font-mono text-[11px] text-muted">{new Date(n.created_at).toLocaleString("en-IN")}</div>
              </div>
              <div className="flex gap-2">
                {n.link && <Link href={n.link} onClick={() => void markOne(n)} className="rounded-lg border border-line px-3 py-1.5 text-xs font-semibold hover:bg-panel2">Open</Link>}
                {!n.read_at && <Btn variant="ghost" onClick={() => void markOne(n)}>Mark read</Btn>}
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}

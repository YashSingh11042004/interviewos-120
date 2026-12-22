"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { ApplicationItem } from "@/components/portal/candidate/ApplicationItem";
import { listMyApplications, type ApplicationRow } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";

export default function CandidateApplicationsPage() {
  return (
    <RoleGate allow={["candidate"]}>
      <Applications />
    </RoleGate>
  );
}

function Applications() {
  const s = usePortalSession();
  const userId = s.userId;
  const [rows, setRows] = useState<ApplicationRow[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    listMyApplications(userId)
      .then((r) => {
        if (alive) setRows(r);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [userId]);

  const refresh = async () => {
    if (!userId) return;
    try {
      setRows(await listMyApplications(userId));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Applications</h1>
        <Link href="/portal/candidate/openings" className="text-sm font-semibold text-accent underline-offset-4 hover:underline">
          Browse open roles
        </Link>
      </div>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {rows === null && !error && <p className="text-sm text-muted">Loading applications…</p>}
      {rows !== null && rows.length === 0 && (
        <Card>
          <p className="text-sm text-muted">You have not applied to any roles yet.</p>
        </Card>
      )}
      {rows?.map((row) => (
        <ApplicationItem key={row.id} row={row} onChanged={() => void refresh()} />
      ))}
    </div>
  );
}

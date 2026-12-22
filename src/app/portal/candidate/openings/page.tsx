"use client";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { OpeningCard } from "@/components/portal/candidate/OpeningCard";
import { getCandidateProfile, listMyApplications, listOpenOpenings, type OpeningWithCompany } from "@/lib/hiring/api";
import { usePortalSession } from "@/lib/hiring/session";
import type { Stage } from "@/lib/hiring/types";

interface OpeningsData {
  openings: OpeningWithCompany[];
  mySkills: string[];
  applied: Map<string, Stage>;
}

async function fetchOpenings(userId: string): Promise<OpeningsData> {
  const [openings, profile, apps] = await Promise.all([
    listOpenOpenings(),
    getCandidateProfile(userId),
    listMyApplications(userId),
  ]);
  return {
    openings,
    mySkills: profile?.skills ?? [],
    applied: new Map(apps.map((a) => [a.opening_id, a.stage] as const)),
  };
}

export default function CandidateOpeningsPage() {
  return (
    <RoleGate allow={["candidate"]}>
      <Openings />
    </RoleGate>
  );
}

function Openings() {
  const s = usePortalSession();
  const userId = s.userId;
  const [data, setData] = useState<OpeningsData | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchOpenings(userId)
      .then((d) => {
        if (alive) setData(d);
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
      setData(await fetchOpenings(userId));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const q = query.trim().toLowerCase();
  const visible = (data?.openings ?? []).filter((o) =>
    q === ""
      ? true
      : [o.title, o.company?.name, o.location, o.skills.join(" ")].some((v) => (v ?? "").toLowerCase().includes(q)),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Open roles</h1>
          <p className="text-sm text-muted">Roles from verified companies that are currently hiring.</p>
        </div>
        <label className="w-full sm:w-72">
          <span className="mb-1 block text-sm font-medium">Search roles</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Title, company, location or skill"
            className="w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-sm"
          />
        </label>
      </div>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      {!data && !error && <p className="text-sm text-muted">Loading roles…</p>}

      {data && (
        <>
          <p className="text-xs text-muted" aria-live="polite">
            {visible.length} {visible.length === 1 ? "role" : "roles"}
          </p>
          {data.openings.length === 0 && (
            <Card>
              <p className="text-sm text-muted">No open roles right now. Check back soon.</p>
            </Card>
          )}
          {data.openings.length > 0 && visible.length === 0 && (
            <Card>
              <p className="text-sm text-muted">No roles match your search.</p>
            </Card>
          )}
          <div className="space-y-3">
            {visible.map((o) => (
              <OpeningCard
                key={o.id}
                opening={o}
                mySkills={data.mySkills}
                appliedStage={data.applied.get(o.id) ?? null}
                onApplied={() => void refresh()}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

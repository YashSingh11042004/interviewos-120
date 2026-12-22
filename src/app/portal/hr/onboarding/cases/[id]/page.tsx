"use client";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { CaseItemReview } from "@/components/portal/onboarding/CaseItemReview";
import { formatDate } from "@/components/portal/onboarding/format";
import { ProgressBar } from "@/components/portal/onboarding/ProgressBar";
import { CaseStatusChip } from "@/components/portal/onboarding/StatusChip";
import { listCaseItems, listCompanyCases, reviewOnboardingItem, type CaseRow } from "@/lib/hiring/api";
import { onboardingProgress } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import type { CaseStatus, OnboardingItem } from "@/lib/hiring/types";

export default function OnboardingCaseDetailPage() {
  return (
    <RoleGate allow={["hr"]}>
      <CaseDetail />
    </RoleGate>
  );
}

interface CaseData {
  caseRow: CaseRow | null;
  items: OnboardingItem[];
}

/** There is no getCase in api.ts, so the company's cases are listed and the one with this id is picked out. */
async function fetchCase(companyId: string, caseId: string): Promise<CaseData> {
  const [cases, items] = await Promise.all([listCompanyCases(companyId), listCaseItems(caseId)]);
  return { caseRow: cases.find((c) => c.id === caseId) ?? null, items };
}

function guidanceFor(status: CaseStatus): string {
  if (status === "cancelled") {
    return "This case was cancelled because the candidate's application was rejected or withdrawn. No action is needed here.";
  }
  if (status === "completed") {
    return "Onboarding is complete. Move the candidate to Joined from the Openings pipeline.";
  }
  return "Approve each submitted item, or send it back with a note. When every required item is approved, the case completes. Then move the candidate to Joined from the Openings pipeline.";
}

function CaseDetail() {
  const { id } = useParams<{ id: string }>();
  const s = usePortalSession();
  const companyId = s.membership?.company_id ?? null;
  const [data, setData] = useState<CaseData | null>(null);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    let alive = true;
    fetchCase(companyId, id)
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
    };
  }, [companyId, id]);

  async function refresh() {
    if (!companyId) return;
    try {
      setData(await fetchCase(companyId, id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function review(item: OnboardingItem, approve: boolean, note: string) {
    setBusyId(item.id);
    setError("");
    try {
      await reviewOnboardingItem(item.id, approve, note);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  if (!data) {
    return error ? <p role="alert" className="text-sm text-bad">{error}</p> : <p className="text-sm text-muted">Loading…</p>;
  }

  const { caseRow, items } = data;
  if (!caseRow) {
    return (
      <Card className="mx-auto max-w-xl space-y-2">
        <h1 className="text-base font-semibold">Case not found</h1>
        <p className="text-sm text-muted">It may belong to another company or may have been removed.</p>
        <Link href="/portal/hr/onboarding/cases" className="text-sm underline">Back to onboarding cases</Link>
      </Card>
    );
  }

  const progress = onboardingProgress(items);

  return (
    <div className="space-y-4">
      <Link href="/portal/hr/onboarding/cases" className="text-sm text-muted underline">
        All onboarding cases
      </Link>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold">{caseRow.candidate_name ?? "Candidate"}</h1>
            <p className="text-sm text-muted">
              {caseRow.opening_title ?? "Untitled opening"} · Started {formatDate(caseRow.created_at)}
            </p>
          </div>
          <CaseStatusChip status={caseRow.status} />
        </div>

        {caseRow.target_join_date && (
          <p className="text-sm">Target join date: {formatDate(caseRow.target_join_date)}</p>
        )}

        <ProgressBar percent={progress.percent} label={`${progress.approved} of ${progress.total} items approved`} />

        <p className="text-sm text-muted">{guidanceFor(caseRow.status)}</p>
        <Link href="/portal/hr/openings" className="inline-block text-sm font-semibold text-accent underline">
          Go to Openings
        </Link>
      </Card>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {items.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">This case has no checklist items.</p>
        </Card>
      ) : (
        items.map((item, i) => (
          <CaseItemReview
            key={item.id}
            item={item}
            index={i}
            busy={busyId === item.id}
            onReview={(approve, note) => void review(item, approve, note)}
          />
        ))
      )}
    </div>
  );
}

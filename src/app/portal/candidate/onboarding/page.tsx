"use client";
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui";
import { RoleGate } from "@/components/portal/PortalShell";
import { CandidateItemCard } from "@/components/portal/onboarding/CandidateItemCard";
import { formatDate, isOverdue, KIND_LABEL } from "@/components/portal/onboarding/format";
import { ProgressBar } from "@/components/portal/onboarding/ProgressBar";
import { CaseStatusChip, ItemStatusChip } from "@/components/portal/onboarding/StatusChip";
import { listCaseItems, listMyOnboardingCases, type CaseRow } from "@/lib/hiring/api";
import { onboardingProgress } from "@/lib/hiring/domain";
import { usePortalSession } from "@/lib/hiring/session";
import type { OnboardingItem } from "@/lib/hiring/types";

export default function CandidateOnboardingPage() {
  return (
    <RoleGate allow={["candidate"]}>
      <MyOnboarding />
    </RoleGate>
  );
}

interface MyOnboardingData {
  cases: CaseRow[];
  /** Checklist items for active cases only, keyed by case id. */
  items: Record<string, OnboardingItem[]>;
}

async function fetchMine(userId: string): Promise<MyOnboardingData> {
  const cases = await listMyOnboardingCases(userId);
  const active = cases.filter((c) => c.status === "active");
  const lists = await Promise.all(active.map((c) => listCaseItems(c.id)));
  return { cases, items: Object.fromEntries(active.map((c, i) => [c.id, lists[i]])) };
}

/** An item is overdue only while the candidate still owes a response. */
function overdue(item: OnboardingItem): boolean {
  const open = item.status === "pending" || item.status === "rejected";
  return open && isOverdue(item.due_on);
}

function dueLabel(item: OnboardingItem): string | null {
  if (!item.due_on) return null;
  return `Due ${formatDate(item.due_on)}${overdue(item) ? " (overdue)" : ""}`;
}

function MyOnboarding() {
  const s = usePortalSession();
  const userId = s.userId;
  const [data, setData] = useState<MyOnboardingData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    fetchMine(userId)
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

  const reload = useCallback(() => {
    if (!userId) return;
    fetchMine(userId)
      .then((d) => {
        setData(d);
        setError("");
      })
      .catch((e: Error) => setError(e.message));
  }, [userId]);

  if (!data) {
    return error ? <p role="alert" className="text-sm text-bad">{error}</p> : <p className="text-sm text-muted">Loading…</p>;
  }

  const active = data.cases.filter((c) => c.status === "active");
  const past = data.cases.filter((c) => c.status !== "active");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Onboarding</h1>
        <p className="text-sm text-muted">
          After a recruiter selects you for a role, your checklist appears here. Complete each item and submit it for review.
        </p>
      </div>

      {error && <p role="alert" className="text-sm text-bad">{error}</p>}

      {data.cases.length === 0 && (
        <Card>
          <p className="text-sm text-muted">No onboarding yet. It starts when a recruiter selects you for a role.</p>
        </Card>
      )}

      {active.map((c) => {
        const items = data.items[c.id] ?? [];
        const progress = onboardingProgress(items);
        return (
          <section key={c.id} aria-labelledby={`case-${c.id}`} className="space-y-3">
            <Card className="space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 id={`case-${c.id}`} className="text-base font-semibold">
                    {c.opening_title ?? "Role"} at {c.company_name ?? "the company"}
                  </h2>
                  {c.target_join_date && (
                    <p className="text-sm text-muted">Target join date: {formatDate(c.target_join_date)}</p>
                  )}
                </div>
                <CaseStatusChip status={c.status} />
              </div>
              <ProgressBar percent={progress.percent} label={`${progress.approved} of ${progress.total} items approved`} />
              {progress.complete && items.length > 0 && (
                <p className="text-sm text-good">All required items are approved.</p>
              )}
            </Card>

            {items.length === 0 && (
              <Card>
                <p className="text-sm text-muted">Nothing to do for this role.</p>
              </Card>
            )}

            {items.map((item, i) => (
              <article key={item.id} aria-labelledby={`item-${item.id}-title`} className="space-y-3 rounded-2xl border border-line bg-panel p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 id={`item-${item.id}-title`} className="text-sm font-semibold">
                      {i + 1}. {item.title}
                    </h3>
                    <p className={`text-xs ${overdue(item) ? "text-bad" : "text-muted"}`}>
                      {KIND_LABEL[item.kind]} · {item.required ? "Required" : "Optional"}
                      {dueLabel(item) && ` · ${dueLabel(item)}`}
                    </p>
                  </div>
                  <ItemStatusChip status={item.status} />
                </div>

                {item.description && <p className="text-sm text-muted">{item.description}</p>}

                {item.status === "rejected" && (
                  <div role="alert" className="rounded-lg border border-bad/40 bg-bad/10 p-3 text-sm">
                    <p className="font-semibold text-bad">Sent back by HR</p>
                    <p className="mt-1">{item.review_note || "Please update this item and resubmit."}</p>
                  </div>
                )}

                <CandidateItemCard
                  key={`${item.id}-${item.status}-${item.submitted_at ?? ""}`}
                  item={item}
                  onSubmitted={reload}
                />
              </article>
            ))}
          </section>
        );
      })}

      {past.length > 0 && (
        <section aria-labelledby="past-cases" className="space-y-2">
          <h2 id="past-cases" className="text-xs font-semibold tracking-wide text-muted">PAST ONBOARDING</h2>
          <Card className="divide-y divide-line p-0">
            {past.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
                <div>
                  <div className="text-sm font-medium">{c.opening_title ?? "Role"} at {c.company_name ?? "the company"}</div>
                  <div className="text-xs text-muted">
                    {c.completed_at ? `Completed ${formatDate(c.completed_at)}` : `Started ${formatDate(c.created_at)}`}
                  </div>
                </div>
                <CaseStatusChip status={c.status} />
              </div>
            ))}
          </Card>
        </section>
      )}
    </div>
  );
}

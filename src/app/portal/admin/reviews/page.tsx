"use client";
import { useState } from "react";
import { RoleGate } from "@/components/portal/PortalShell";
import { Badge, EmptyState, ErrorAlert, errorMessage, fmtDateTime, sectionCls, useAsync } from "@/components/portal/hr/shared";
import { Btn } from "@/components/ui";
import { adminListReviews, adminModerateReview } from "@/lib/marketplace/api";

export default function AdminReviewsPage() {
  return (
    <RoleGate allow={["admin"]}>
      <Inner />
    </RoleGate>
  );
}

function Inner() {
  const [view, setView] = useState<"published" | "hidden">("published");
  const list = useAsync(() => adminListReviews(view), [view]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const moderate = async (id: string, visibility: "published" | "hidden") => {
    if (visibility === "hidden" && !window.confirm("Hide this review from the public? The reviewer and the project participants can still see it.")) return;
    setBusyId(id);
    setError(null);
    try {
      await adminModerateReview(id, visibility);
      list.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Reviews and moderation</h1>
        <p className="text-sm text-muted">Only reviews on completed projects exist. Hide a review only for policy reasons.</p>
      </div>
      <div role="group" aria-label="Review visibility" className="flex gap-1.5">
        {(["published", "hidden"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
            className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${view === v ? "bg-accent/15 text-fg ring-1 ring-accent/30" : "text-muted hover:bg-panel2"}`}>
            {v === "published" ? "Published" : "Hidden"}
          </button>
        ))}
      </div>
      <ErrorAlert message={error ?? list.error} />
      {list.loading ? <p className="text-sm text-muted">Loading reviews…</p> : (list.data ?? []).length === 0 ? (
        <EmptyState>No {view} reviews.</EmptyState>
      ) : (
        <ul className="space-y-3" aria-label="Reviews">
          {(list.data ?? []).map((r) => (
            <li key={r.id} className={`${sectionCls} space-y-2`}>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone="accent">Overall {r.overall}/5</Badge>
                <Badge tone="muted">{r.reviewer_side === "client" ? "From client" : "From company"}</Badge>
                <span className="text-xs text-muted">{fmtDateTime(r.created_at)}</span>
              </div>
              <p className="text-sm">{r.comment || "No written comment."}</p>
              {view === "published" ? (
                <Btn disabled={busyId === r.id} onClick={() => void moderate(r.id, "hidden")}>Hide review</Btn>
              ) : (
                <Btn disabled={busyId === r.id} onClick={() => void moderate(r.id, "published")}>Publish again</Btn>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { deleteInterview, listInterviewsFor } from "@/lib/hiring/api";
import type { Interview, InterviewStatus } from "@/lib/hiring/types";
import { Badge, type BadgeTone, EmptyState, ErrorAlert, errorMessage, fmtDateTime, useAsync } from "./shared";
import { InterviewFeedbackForm } from "./InterviewFeedbackForm";
import { InterviewScheduleForm } from "./InterviewScheduleForm";

const MODE_LABEL: Record<string, string> = { video: "Video call", phone: "Phone", onsite: "On site", take_home: "Take-home task" };
const STATUS_TONE: Record<InterviewStatus, BadgeTone> = { scheduled: "accent", completed: "good", cancelled: "muted", no_show: "warn" };
const RECOMMENDATION_LABEL: Record<string, string> = { strong_yes: "Strong yes", yes: "Yes", no: "No", strong_no: "Strong no" };

/** Interviews for one submission: schedule, record feedback, delete. */
export function InterviewPanel({ submissionId, userId }: { submissionId: string; userId: string | null }) {
  const interviews = useAsync(() => listInterviewsFor([submissionId]), [submissionId]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remove = async (iv: Interview) => {
    if (!window.confirm("Delete this interview? Its feedback will be lost.")) return;
    setError(null);
    setBusyId(iv.id);
    try {
      await deleteInterview(iv.id);
      interviews.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusyId(null);
    }
  };

  const rows = interviews.data ?? [];

  return (
    <div className="space-y-3">
      <ErrorAlert message={error ?? interviews.error} />
      {interviews.loading ? (
        <p className="text-sm text-muted">Loading interviews…</p>
      ) : rows.length === 0 ? (
        <EmptyState>No interviews yet.</EmptyState>
      ) : (
        <ul className="space-y-3">
          {rows.map((iv) => (
            <li key={iv.id} className="space-y-2 rounded-xl border border-line p-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-medium">{fmtDateTime(iv.scheduled_at)}</div>
                <Badge tone={STATUS_TONE[iv.status]}>{iv.status.replace("_", " ")}</Badge>
              </div>
              <div className="text-xs text-muted">
                {MODE_LABEL[iv.mode] ?? iv.mode}
                {iv.interviewer ? ` · ${iv.interviewer}` : ""}
              </div>
              {iv.meeting_url && (
                <a href={iv.meeting_url} target="_blank" rel="noopener noreferrer" className="text-xs underline">Meeting link</a>
              )}
              {(iv.rating != null || iv.recommendation) && (
                <div className="text-xs">
                  {iv.rating != null && <span>Rating {iv.rating}/5</span>}
                  {iv.rating != null && iv.recommendation && <span> · </span>}
                  {iv.recommendation && <span>{RECOMMENDATION_LABEL[iv.recommendation]}</span>}
                </div>
              )}
              {iv.feedback && <p className="whitespace-pre-line text-xs text-muted">{iv.feedback}</p>}

              {editingId === iv.id ? (
                <InterviewFeedbackForm
                  interview={iv}
                  onCancel={() => setEditingId(null)}
                  onSaved={() => {
                    setEditingId(null);
                    interviews.reload();
                  }}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Btn variant="ghost" onClick={() => { setError(null); setEditingId(iv.id); }} disabled={busyId === iv.id}>
                    Update outcome
                  </Btn>
                  <Btn variant="ghost" className="text-bad" onClick={() => void remove(iv)} disabled={busyId === iv.id} aria-label={`Delete interview on ${fmtDateTime(iv.scheduled_at)}`}>
                    Delete
                  </Btn>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <InterviewScheduleForm submissionId={submissionId} userId={userId} onSaved={() => interviews.reload()} />
    </div>
  );
}

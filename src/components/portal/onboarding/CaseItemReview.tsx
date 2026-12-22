"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { labelCls } from "./classes";
import { formatDate, KIND_LABEL } from "./format";
import { ItemStatusChip } from "./StatusChip";
import { ResponseView } from "./ResponseView";
import type { OnboardingItem } from "@/lib/hiring/types";

interface CaseItemReviewProps {
  item: OnboardingItem;
  index: number;
  /** True while this item's review request is in flight. */
  busy: boolean;
  onReview: (approve: boolean, note: string) => void;
}

/** One checklist item on the recruiter's case page: what was submitted, plus approve or reject when it is waiting for review. */
export function CaseItemReview({ item, index, busy, onReview }: CaseItemReviewProps) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const titleId = `case-item-${item.id}-title`;
  const noteId = `case-item-${item.id}-note`;

  function reject() {
    if (!note.trim()) {
      setNoteError("Add a note so the candidate knows what to fix.");
      return;
    }
    setNoteError("");
    onReview(false, note);
  }

  const showNote = item.review_note && (item.status === "approved" || item.status === "rejected");

  return (
    <article aria-labelledby={titleId} className="space-y-3 rounded-2xl border border-line bg-panel p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 id={titleId} className="text-sm font-semibold">
            {index + 1}. {item.title}
          </h3>
          <p className="text-xs text-muted">
            {KIND_LABEL[item.kind]} · {item.required ? "Required" : "Optional"}
            {item.due_on && ` · Due ${formatDate(item.due_on)}`}
            {item.submitted_at && ` · Submitted ${formatDate(item.submitted_at)}`}
          </p>
        </div>
        <ItemStatusChip status={item.status} />
      </div>

      {item.description && <p className="text-sm text-muted">{item.description}</p>}

      <div className="rounded-xl bg-panel2/60 p-3">
        <ResponseView item={item} />
      </div>

      {showNote && (
        <p className="text-sm">
          <span className="font-semibold">Review note:</span> {item.review_note}
        </p>
      )}

      {item.status === "submitted" && !rejecting && (
        <div className="flex flex-wrap gap-2">
          <Btn variant="primary" disabled={busy} onClick={() => onReview(true, "")}>
            {busy ? "Saving…" : "Approve"}
          </Btn>
          <Btn disabled={busy} onClick={() => setRejecting(true)}>
            Reject
          </Btn>
        </div>
      )}

      {item.status === "submitted" && rejecting && (
        <div className="space-y-2">
          <label htmlFor={noteId} className={labelCls}>
            <span>Reason for sending it back (the candidate sees this) <span className="text-bad">*</span></span>
            <textarea
              id={noteId}
              rows={2}
              maxLength={1000}
              value={note}
              disabled={busy}
              aria-invalid={noteError ? true : undefined}
              onChange={(e) => setNote(e.target.value)}
              className="w-full rounded-lg border border-line bg-panel px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-accent/40"
            />
          </label>
          {noteError && <p role="alert" className="text-xs text-bad">{noteError}</p>}
          <div className="flex gap-2">
            <Btn variant="primary" disabled={busy} onClick={reject}>
              {busy ? "Sending…" : "Send back"}
            </Btn>
            <Btn variant="ghost" disabled={busy} onClick={() => { setRejecting(false); setNote(""); setNoteError(""); }}>
              Cancel
            </Btn>
          </div>
        </div>
      )}
    </article>
  );
}

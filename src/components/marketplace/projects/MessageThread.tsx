"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { ErrorAlert, TextAreaField, fmtDateTime, useAsync, EmptyState, errorMessage, sectionCls } from "@/components/portal/hr/shared";
import { listProposalMessages, postProposalMessage } from "@/lib/marketplace/api";

const KIND_LABEL: Record<string, string> = {
  message: "", clarification: "Clarification request", revision_request: "Revision request", system: "System",
};

/** One conversation per proposal. The client and the bidding company see the same thread. */
export function MessageThread({ proposalId }: { proposalId: string }) {
  const thread = useAsync(() => listProposalMessages(proposalId), [proposalId]);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const text = body.trim();
    if (!text) {
      setError("Write a message first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await postProposalMessage(proposalId, text);
      setBody("");
      thread.reload();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className={sectionCls} aria-labelledby={`thread-${proposalId}`}>
      <h3 id={`thread-${proposalId}`} className="mb-3 text-sm font-semibold">Messages on this proposal</h3>
      {thread.loading && <p className="text-sm text-muted">Loading messages…</p>}
      <ErrorAlert message={thread.error} />
      {!thread.loading && (thread.data ?? []).length === 0 && <EmptyState>No messages yet.</EmptyState>}
      <ul className="mb-3 max-h-80 space-y-2 overflow-y-auto" aria-label="Message history">
        {(thread.data ?? []).map((m) => (
          <li key={m.id} className="rounded-lg border border-line bg-panel2 px-3 py-2 text-sm">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
              {KIND_LABEL[m.kind] && <span className="font-semibold text-fg">{KIND_LABEL[m.kind]}</span>}
              <span>{fmtDateTime(m.created_at)}</span>
            </div>
            <p className="whitespace-pre-line">{m.body}</p>
          </li>
        ))}
      </ul>
      <div className="space-y-2">
        <TextAreaField id={`msg-${proposalId}`} label="Write a message" rows={3} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} />
        <ErrorAlert message={error} />
        <Btn variant="primary" onClick={send} disabled={busy}>{busy ? "Sending…" : "Send message"}</Btn>
      </div>
    </section>
  );
}

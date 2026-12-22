"use client";
import { useState } from "react";
import { z } from "zod";
import { Btn } from "@/components/ui";
import { addSubmissionNote, listSubmissionEvents, profileNames } from "@/lib/hiring/api";
import { STAGE_LABEL } from "@/lib/hiring/domain";
import { Badge, ErrorAlert, TextAreaField, errorMessage, fmtDateTime, useAsync, zodErrors } from "./shared";

const noteSchema = z.object({
  body: z.string().trim().min(1, "Write a note first").max(2000, "Keep notes under 2000 characters"),
});

/** Timeline of stage changes and internal notes. Notes are visible to the recruiting team only. */
export function SubmissionTimeline({ submissionId, userId }: { submissionId: string; userId: string | null }) {
  const timeline = useAsync(
    async () => {
      const events = await listSubmissionEvents(submissionId);
      const names = await profileNames(events.map((e) => e.actor_id ?? ""));
      return { events, names };
    },
    [submissionId],
  );

  const [body, setBody] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const addNote = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!userId) return;
    const parsed = noteSchema.safeParse({ body });
    if (!parsed.success) {
      setError(zodErrors(parsed.error.issues).body);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await addSubmissionNote(submissionId, userId, parsed.data.body);
      setBody("");
      timeline.reload();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const events = timeline.data?.events ?? [];

  return (
    <div className="space-y-3">
      <ErrorAlert message={timeline.error} />
      {timeline.loading ? (
        <p className="text-sm text-muted">Loading timeline…</p>
      ) : (
        <ol className="space-y-3 border-l border-line pl-4">
          {events.map((ev) => {
            const actor = ev.actor_id ? timeline.data?.names.get(ev.actor_id) || "Team member" : "System";
            return (
              <li key={ev.id} className="relative text-sm">
                <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-accent" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>{fmtDateTime(ev.created_at)}</span>
                  <span>· {actor}</span>
                  {ev.kind === "note" && <Badge tone="warn">Internal note</Badge>}
                </div>
                {ev.kind === "created" && <p className="font-medium">Application created</p>}
                {ev.kind === "stage" && (
                  <p className="font-medium">
                    {ev.from_stage ? `${STAGE_LABEL[ev.from_stage]} → ` : ""}
                    {ev.to_stage ? STAGE_LABEL[ev.to_stage] : "Stage changed"}
                  </p>
                )}
                {ev.body && <p className="mt-0.5 whitespace-pre-line text-muted">{ev.body}</p>}
              </li>
            );
          })}
          {!timeline.loading && events.length === 0 && <p className="text-sm text-muted">No activity yet.</p>}
        </ol>
      )}

      <form onSubmit={addNote} noValidate className="space-y-2 rounded-xl border border-line p-3" aria-label="Add internal note">
        <TextAreaField
          id="note-body"
          label="Internal note"
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          error={error}
          hint="Only your recruiting team sees this. The candidate does not."
          maxLength={2000}
        />
        <ErrorAlert message={formError} />
        <Btn type="submit" disabled={busy || !userId}>
          {busy ? "Adding…" : "Add note"}
        </Btn>
      </form>
    </div>
  );
}

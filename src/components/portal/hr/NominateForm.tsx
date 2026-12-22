"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { nominateCandidate } from "@/lib/hiring/api";
import { nominationSchema } from "@/lib/hiring/schemas";
import { ErrorAlert, TextAreaField, errorMessage, zodErrors } from "./shared";

interface Props {
  openingId: string;
  candidateId: string;
  onDone: () => void;
  onCancel: () => void;
}

/** Inline form to nominate one discoverable candidate for the chosen role. */
export function NominateForm({ openingId, candidateId, onDone, onCancel }: Props) {
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const parsed = nominationSchema.safeParse({ opening_id: openingId, candidate_id: candidateId, note });
    if (!parsed.success) {
      const errs = zodErrors(parsed.error.issues);
      setError(errs.note ?? errs.opening_id ?? errs.candidate_id);
      return;
    }
    setError(undefined);
    setBusy(true);
    try {
      await nominateCandidate(parsed.data.opening_id, parsed.data.candidate_id, parsed.data.note);
      onDone();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="mt-3 space-y-2 rounded-xl border border-line bg-panel2/50 p-3" aria-label="Nominate candidate">
      <TextAreaField
        id={`nom-${candidateId}`}
        label="Why this candidate fits (shared with the team)"
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        error={error}
        maxLength={1000}
      />
      <ErrorAlert message={formError} />
      <div className="flex gap-2">
        <Btn variant="primary" type="submit" disabled={busy}>{busy ? "Nominating…" : "Nominate"}</Btn>
        <Btn type="button" variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Btn>
      </div>
    </form>
  );
}

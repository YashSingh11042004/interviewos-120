"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { scheduleInterview } from "@/lib/hiring/api";
import { interviewSchema } from "@/lib/hiring/schemas";
import type { InterviewMode } from "@/lib/hiring/types";
import { ErrorAlert, SelectField, TextField, errorMessage, zodErrors } from "./shared";

const MODES: [InterviewMode, string][] = [
  ["video", "Video call"],
  ["phone", "Phone"],
  ["onsite", "On site"],
  ["take_home", "Take-home task"],
];

interface Values {
  scheduled_at: string;
  mode: string;
  interviewer: string;
  meeting_url: string;
}

const EMPTY: Values = { scheduled_at: "", mode: "video", interviewer: "", meeting_url: "" };

export function InterviewScheduleForm({ submissionId, userId, onSaved }: { submissionId: string; userId: string | null; onSaved: () => void }) {
  const [values, setValues] = useState<Values>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    if (!userId) return;
    const parsed = interviewSchema.safeParse(values);
    const errs: Record<string, string> = parsed.success ? {} : zodErrors(parsed.error.issues);
    if (!errs.scheduled_at && Number.isNaN(Date.parse(values.scheduled_at))) errs.scheduled_at = "Pick a valid date and time";
    if (!parsed.success || Object.keys(errs).length > 0) {
      setErrors(errs);
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await scheduleInterview({
        submission_id: submissionId,
        created_by: userId,
        scheduled_at: new Date(values.scheduled_at).toISOString(),
        mode: parsed.data.mode,
        interviewer: parsed.data.interviewer,
        meeting_url: parsed.data.meeting_url,
      });
      setValues(EMPTY);
      onSaved();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 rounded-xl border border-line p-3 sm:grid-cols-2" aria-label="Schedule interview">
      <h4 className="text-sm font-semibold sm:col-span-2">Schedule an interview</h4>
      <TextField id="iv-when" label="Date and time" type="datetime-local" value={values.scheduled_at} onChange={set("scheduled_at")} error={errors.scheduled_at} required />
      <SelectField id="iv-mode" label="Mode" value={values.mode} onChange={set("mode")} error={errors.mode}>
        {MODES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </SelectField>
      <TextField id="iv-interviewer" label="Interviewer" value={values.interviewer} onChange={set("interviewer")} error={errors.interviewer} maxLength={120} />
      <TextField id="iv-url" label="Meeting link" placeholder="https://" value={values.meeting_url} onChange={set("meeting_url")} error={errors.meeting_url} />
      <div className="space-y-2 sm:col-span-2">
        <ErrorAlert message={formError} />
        <Btn type="submit" disabled={busy || !userId}>{busy ? "Scheduling…" : "Schedule"}</Btn>
      </div>
    </form>
  );
}

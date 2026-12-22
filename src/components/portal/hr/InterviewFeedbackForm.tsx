"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { updateInterview } from "@/lib/hiring/api";
import { feedbackSchema } from "@/lib/hiring/schemas";
import { INTERVIEW_STATUSES, RECOMMENDATIONS, type Interview } from "@/lib/hiring/types";
import { ErrorAlert, SelectField, TextAreaField, errorMessage, zodErrors } from "./shared";

const STATUS_LABEL: Record<string, string> = { scheduled: "Scheduled", completed: "Completed", cancelled: "Cancelled", no_show: "No show" };
const RECOMMENDATION_LABEL: Record<string, string> = { strong_yes: "Strong yes", yes: "Yes", no: "No", strong_no: "Strong no" };

interface Values {
  status: string;
  rating: string;
  recommendation: string;
  feedback: string;
}

/** Records outcome, rating and feedback for one interview. Feedback is internal. */
export function InterviewFeedbackForm({ interview, onSaved, onCancel }: { interview: Interview; onSaved: () => void; onCancel: () => void }) {
  const [values, setValues] = useState<Values>({
    status: interview.status,
    rating: interview.rating?.toString() ?? "",
    recommendation: interview.recommendation ?? "",
    feedback: interview.feedback,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof Values) => (e: React.ChangeEvent<HTMLSelectElement | HTMLTextAreaElement>) =>
    setValues((v) => ({ ...v, [key]: e.target.value }));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    const parsed = feedbackSchema.safeParse({
      status: values.status,
      rating: values.rating === "" ? null : values.rating,
      recommendation: values.recommendation === "" ? null : values.recommendation,
      feedback: values.feedback,
    });
    if (!parsed.success) {
      setErrors(zodErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await updateInterview(interview.id, parsed.data);
      onSaved();
    } catch (err) {
      setFormError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const idp = `fb-${interview.id}`;
  return (
    <form onSubmit={submit} noValidate className="grid gap-3 rounded-xl border border-line bg-panel2/50 p-3 sm:grid-cols-3" aria-label="Interview feedback">
      <SelectField id={`${idp}-status`} label="Outcome" value={values.status} onChange={set("status")} error={errors.status}>
        {INTERVIEW_STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
      </SelectField>
      <SelectField id={`${idp}-rating`} label="Rating (1-5)" value={values.rating} onChange={set("rating")} error={errors.rating}>
        <option value="">Not rated</option>
        {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
      </SelectField>
      <SelectField id={`${idp}-rec`} label="Recommendation" value={values.recommendation} onChange={set("recommendation")} error={errors.recommendation}>
        <option value="">None</option>
        {RECOMMENDATIONS.map((r) => <option key={r} value={r}>{RECOMMENDATION_LABEL[r]}</option>)}
      </SelectField>
      <div className="sm:col-span-3">
        <TextAreaField id={`${idp}-feedback`} label="Feedback" rows={4} value={values.feedback} onChange={set("feedback")} error={errors.feedback} maxLength={4000} hint="Internal. Up to 4000 characters." />
      </div>
      <div className="space-y-2 sm:col-span-3">
        <ErrorAlert message={formError} />
        <div className="flex gap-2">
          <Btn variant="primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save feedback"}</Btn>
          <Btn type="button" variant="ghost" onClick={onCancel} disabled={busy}>Cancel</Btn>
        </div>
      </div>
    </form>
  );
}

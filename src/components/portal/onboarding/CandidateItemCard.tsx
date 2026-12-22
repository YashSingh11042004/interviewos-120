"use client";
import { useState } from "react";
import { Btn } from "@/components/ui";
import { submitOnboardingItem } from "@/lib/hiring/api";
import { validateItemResponse } from "@/lib/hiring/domain";
import type { OnboardingItem } from "@/lib/hiring/types";
import { checkCls, inputCls, labelCls } from "./classes";
import { FormRenderer } from "./FormRenderer";
import { buildResponse, initialValues } from "./responses";
import { ResponseView } from "./ResponseView";

interface CandidateItemCardProps {
  item: OnboardingItem;
  /** Called after a successful submit so the page reloads the case. */
  onSubmitted: () => void;
}

/**
 * The candidate's response area for one onboarding item. Pending and rejected items are editable;
 * submitted and approved items are read-only.
 */
export function CandidateItemCard({ item, onSubmitted }: CandidateItemCardProps) {
  const [values, setValues] = useState<Record<string, unknown>>(() => initialValues(item));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);

  const editable = item.status === "pending" || item.status === "rejected";
  if (!editable) return <ResponseView item={item} />;

  const errId = `item-${item.id}-error`;
  const set = (key: string, value: unknown) => setValues((v) => ({ ...v, [key]: value }));

  async function submit() {
    const response = buildResponse(item, values);
    const found = validateItemResponse(item, response);
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    setServerError("");
    try {
      await submitOnboardingItem(item.id, response);
      onSubmitted();
    } catch (e) {
      setServerError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const itemError = errors._item;

  return (
    <form
      noValidate
      aria-label={`Respond to ${item.title}`}
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {item.kind === "form" && (
        <FormRenderer
          idPrefix={`item-${item.id}`}
          fields={item.fields}
          values={values}
          errors={errors}
          disabled={busy}
          onChange={set}
        />
      )}

      {item.kind === "document" && (
        <label className={labelCls}>
          <span>Link to the document (http or https) <span className="text-bad">*</span></span>
          <input
            type="url"
            className={inputCls}
            placeholder="https://"
            value={String(values.url ?? "")}
            disabled={busy}
            aria-invalid={itemError ? true : undefined}
            aria-describedby={itemError ? errId : undefined}
            onChange={(e) => set("url", e.target.value)}
          />
        </label>
      )}

      {item.kind === "acknowledgement" && (
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className={checkCls}
            checked={values.acknowledged === true}
            disabled={busy}
            aria-invalid={itemError ? true : undefined}
            aria-describedby={itemError ? errId : undefined}
            onChange={(e) => set("acknowledged", e.target.checked)}
          />
          <span>I have read this and acknowledge it</span>
        </label>
      )}

      {item.kind === "task" && <p className="text-sm text-muted">Mark this as done once you have completed it.</p>}

      {itemError && <p id={errId} role="alert" className="text-xs text-bad">{itemError}</p>}
      {serverError && <p role="alert" className="text-sm text-bad">{serverError}</p>}

      <div className="flex justify-end">
        <Btn type="submit" variant="primary" disabled={busy}>
          {busy ? "Submitting…" : item.kind === "task" ? "Mark done" : "Submit"}
        </Btn>
      </div>
    </form>
  );
}

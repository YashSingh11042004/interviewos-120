"use client";
import { checkCls, inputCls, labelCls } from "./classes";
import type { OnboardingField } from "@/lib/hiring/types";

export interface FormRendererProps {
  /** Prefix for element ids, so several forms can share a page. */
  idPrefix: string;
  fields: OnboardingField[];
  values: Record<string, unknown>;
  /** Messages by field key. */
  errors?: Record<string, string>;
  disabled?: boolean;
  onChange?: (key: string, value: unknown) => void;
}

interface AriaProps {
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

function asText(v: unknown): string {
  return v === undefined || v === null ? "" : String(v);
}

/**
 * Renders an onboarding form. Used by the candidate's editable form and, disabled, by recruiters
 * to preview a template and to read a candidate's response.
 */
export function FormRenderer({ idPrefix, fields, values, errors = {}, disabled = false, onChange }: FormRendererProps) {
  if (fields.length === 0) return <p className="text-sm text-muted">This form has no fields.</p>;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((f, i) => {
        const id = `${idPrefix}-${f.key}`;
        const errId = `${id}-error`;
        const err = errors[f.key];
        const aria: AriaProps = { "aria-invalid": err ? true : undefined, "aria-describedby": err ? errId : undefined };
        const wide = f.type === "textarea";

        return (
          <div key={`${f.key}-${i}`} className={wide ? "sm:col-span-2" : undefined}>
            {f.type === "checkbox" ? (
              <label htmlFor={id} className="flex items-start gap-2 text-sm">
                <input
                  id={id}
                  type="checkbox"
                  className={checkCls}
                  checked={values[f.key] === true}
                  disabled={disabled}
                  {...aria}
                  onChange={(e) => onChange?.(f.key, e.target.checked)}
                />
                <span>
                  {f.label}
                  {f.required && <span className="text-bad"> *</span>}
                </span>
              </label>
            ) : (
              <label htmlFor={id} className={labelCls}>
                <span>
                  {f.label}
                  {f.required && <span className="text-bad"> *</span>}
                </span>
                <Control
                  field={f}
                  id={id}
                  value={asText(values[f.key])}
                  disabled={disabled}
                  aria={aria}
                  onValue={(v) => onChange?.(f.key, v)}
                />
              </label>
            )}
            {err && <p id={errId} role="alert" className="mt-1 text-xs text-bad">{err}</p>}
          </div>
        );
      })}
    </div>
  );
}

function Control({
  field,
  id,
  value,
  disabled,
  aria,
  onValue,
}: {
  field: OnboardingField;
  id: string;
  value: string;
  disabled: boolean;
  aria: AriaProps;
  onValue: (v: string) => void;
}) {
  switch (field.type) {
    case "textarea":
      return (
        <textarea
          id={id}
          rows={3}
          className={inputCls}
          value={value}
          disabled={disabled}
          {...aria}
          onChange={(e) => onValue(e.target.value)}
        />
      );
    case "select":
      return (
        <select id={id} className={inputCls} value={value} disabled={disabled} {...aria} onChange={(e) => onValue(e.target.value)}>
          <option value="">Select…</option>
          {field.options?.map((o) => (
            <option key={o} value={o}>{o}</option>
          ))}
        </select>
      );
    case "checkbox":
      return null;
    default:
      return (
        <input
          id={id}
          type={field.type}
          className={inputCls}
          value={value}
          disabled={disabled}
          autoComplete="off"
          {...aria}
          onChange={(e) => onValue(e.target.value)}
        />
      );
  }
}

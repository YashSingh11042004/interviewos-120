"use client";
import { FIELD_TYPE_LABEL } from "./format";
import { checkCls, dangerBtnCls, inputCls, labelCls, smallBtnCls } from "./classes";
import { ReorderButtons } from "./ReorderButtons";
import { emptyField, type DraftField } from "./templateDraft";
import { FIELD_TYPES, type FieldType } from "@/lib/hiring/types";

interface FieldEditorProps {
  fields: DraftField[];
  /** Messages by field index. */
  errors: Record<number, string>;
  onChange: (fields: DraftField[]) => void;
  disabled?: boolean;
}

/** Editor for the fields of one form item. Keys are validated by validateFieldDefinitions on save. */
export function FieldEditor({ fields, errors, onChange, disabled }: FieldEditorProps) {
  const update = (i: number, patch: Partial<DraftField>) =>
    onChange(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));

  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= fields.length) return;
    const next = [...fields];
    [next[i], next[j]] = [next[j], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {fields.length === 0 && <p className="text-xs text-muted">No fields yet.</p>}
      {fields.map((f, i) => (
        <div key={f.uid} className="space-y-2 rounded-xl border border-line bg-panel2/50 p-3">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className={labelCls}>
              <span>Key (lower_snake_case)</span>
              <input
                className={inputCls}
                value={f.key}
                maxLength={40}
                disabled={disabled}
                placeholder="blood_group"
                onChange={(e) => update(i, { key: e.target.value })}
              />
            </label>
            <label className={labelCls}>
              <span>Label</span>
              <input
                className={inputCls}
                value={f.label}
                maxLength={80}
                disabled={disabled}
                placeholder="Blood group"
                onChange={(e) => update(i, { label: e.target.value })}
              />
            </label>
            <label className={labelCls}>
              <span>Type</span>
              <select
                className={inputCls}
                value={f.type}
                disabled={disabled}
                onChange={(e) => update(i, { type: e.target.value as FieldType })}
              >
                {FIELD_TYPES.map((t) => (
                  <option key={t} value={t}>{FIELD_TYPE_LABEL[t]}</option>
                ))}
              </select>
            </label>
            {f.type === "select" && (
              <label className={labelCls}>
                <span>Options (comma separated)</span>
                <input
                  className={inputCls}
                  value={f.optionsText}
                  disabled={disabled}
                  placeholder="A+, B+, O+"
                  onChange={(e) => update(i, { optionsText: e.target.value })}
                />
              </label>
            )}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                className={checkCls}
                checked={f.required}
                disabled={disabled}
                onChange={(e) => update(i, { required: e.target.checked })}
              />
              <span>Required</span>
            </label>
          </div>
          {errors[i] && <p role="alert" className="text-xs text-bad">{errors[i]}</p>}
          <div className="flex flex-wrap gap-1.5">
            <ReorderButtons
              label={`field ${i + 1}`}
              index={i}
              count={fields.length}
              disabled={disabled}
              onMove={(dir) => move(i, dir)}
            />
            <button
              type="button"
              className={dangerBtnCls}
              aria-label={`Remove field ${i + 1}`}
              disabled={disabled}
              onClick={() => onChange(fields.filter((_, j) => j !== i))}
            >
              Remove
            </button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className={smallBtnCls}
        disabled={disabled}
        onClick={() => onChange([...fields, emptyField()])}
      >
        + Add field
      </button>
    </div>
  );
}

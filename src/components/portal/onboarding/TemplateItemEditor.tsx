"use client";
import { Card } from "@/components/ui";
import { checkCls, dangerBtnCls, inputCls, labelCls } from "./classes";
import { FieldEditor } from "./FieldEditor";
import { FormRenderer } from "./FormRenderer";
import { KIND_LABEL } from "./format";
import { ReorderButtons } from "./ReorderButtons";
import { toOnboardingField, type DraftItem } from "./templateDraft";
import { ONBOARDING_KINDS, type OnboardingKind } from "@/lib/hiring/types";

interface TemplateItemEditorProps {
  item: DraftItem;
  index: number;
  count: number;
  errors: string[];
  fieldErrors: Record<number, string>;
  disabled: boolean;
  onChange: (patch: Partial<DraftItem>) => void;
  onMove: (dir: -1 | 1) => void;
  onRemove: () => void;
}

/** One row of the template editor: the item's details, its form fields (for form items), and a candidate preview. */
export function TemplateItemEditor({
  item,
  index,
  count,
  errors,
  fieldErrors,
  disabled,
  onChange,
  onMove,
  onRemove,
}: TemplateItemEditorProps) {
  const label = `item ${index + 1}`;
  const previewFields = item.fields.map(toOnboardingField).filter((f) => f.key !== "");

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">
          {index + 1}. {KIND_LABEL[item.kind]}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <ReorderButtons label={label} index={index} count={count} disabled={disabled} onMove={onMove} />
          <button
            type="button"
            className={dangerBtnCls}
            aria-label={`Remove ${label}`}
            disabled={disabled}
            onClick={onRemove}
          >
            Remove
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelCls}>
          <span>Kind</span>
          <select
            className={inputCls}
            value={item.kind}
            disabled={disabled}
            onChange={(e) => onChange({ kind: e.target.value as OnboardingKind })}
          >
            {ONBOARDING_KINDS.map((k) => (
              <option key={k} value={k}>{KIND_LABEL[k]}</option>
            ))}
          </select>
        </label>
        <label className={labelCls}>
          <span>Title</span>
          <input
            className={inputCls}
            value={item.title}
            maxLength={120}
            disabled={disabled}
            placeholder="ID proof"
            onChange={(e) => onChange({ title: e.target.value })}
          />
        </label>
        <label className={`${labelCls} sm:col-span-2`}>
          <span>Description (shown to the candidate)</span>
          <textarea
            className={inputCls}
            rows={2}
            maxLength={500}
            value={item.description}
            disabled={disabled}
            onChange={(e) => onChange({ description: e.target.value })}
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className={checkCls}
            checked={item.required}
            disabled={disabled}
            onChange={(e) => onChange({ required: e.target.checked })}
          />
          <span>Required before the case can complete</span>
        </label>
        <label className={labelCls}>
          <span>Due days after selection (0 to 365, blank for none)</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={365}
            className={inputCls}
            value={item.dueDays}
            disabled={disabled}
            placeholder="None"
            onChange={(e) => onChange({ dueDays: e.target.value })}
          />
        </label>
      </div>

      {item.kind === "form" && (
        <div className="space-y-2">
          <h4 className="text-xs font-semibold text-muted">Form fields</h4>
          <FieldEditor
            fields={item.fields}
            errors={fieldErrors}
            disabled={disabled}
            onChange={(fields) => onChange({ fields })}
          />
          {previewFields.length > 0 && (
            <details className="rounded-xl border border-line p-3">
              <summary className="cursor-pointer text-xs font-semibold text-muted">Preview as the candidate sees it</summary>
              <div className="mt-3">
                <FormRenderer idPrefix={`preview-${item.uid}`} fields={previewFields} values={{}} disabled />
              </div>
            </details>
          )}
        </div>
      )}

      {errors.map((msg, i) => (
        <p key={`${i}-${msg}`} role="alert" className="text-xs text-bad">{msg}</p>
      ))}
    </Card>
  );
}

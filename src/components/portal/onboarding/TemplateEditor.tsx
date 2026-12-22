"use client";
import { useEffect, useState } from "react";
import { Btn, Card } from "@/components/ui";
import { deleteTemplate, saveTemplate, type TemplateWithItems } from "@/lib/hiring/api";
import { inputCls, labelCls, smallBtnCls } from "./classes";
import { KIND_LABEL } from "./format";
import { TemplateItemEditor } from "./TemplateItemEditor";
import {
  countErrors,
  draftFromTemplate,
  emptyErrors,
  emptyItem,
  fieldErrorsFor,
  MAX_ITEMS,
  standardChecklist,
  validateDraft,
  type DraftErrors,
  type DraftItem,
  type DraftTemplate,
} from "./templateDraft";
import { ONBOARDING_KINDS, type OnboardingKind } from "@/lib/hiring/types";

interface TemplateEditorProps {
  /** Null means a new template. */
  template: TemplateWithItems | null;
  onSaved: (id: string) => void;
  onDeleted: () => void;
  /** Reports whether the draft differs from what was loaded, so the parent can confirm before switching. */
  onDirtyChange: (dirty: boolean) => void;
}

/**
 * Editor for one onboarding template. The parent remounts it (via key) when the selection changes,
 * so the draft always starts from the template that was loaded.
 */
export function TemplateEditor({ template, onSaved, onDeleted, onDirtyChange }: TemplateEditorProps) {
  const [initial] = useState(() => draftFromTemplate(template));
  const [draft, setDraft] = useState<DraftTemplate>(initial);
  const [baseline] = useState(() => JSON.stringify(initial));
  const [errors, setErrors] = useState<DraftErrors>(emptyErrors);
  const [saveError, setSaveError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    onDirtyChange(JSON.stringify(draft) !== baseline);
  }, [draft, baseline, onDirtyChange]);

  const templateId = template?.id ?? null;

  const updateItem = (i: number, patch: Partial<DraftItem>) =>
    setDraft((d) => ({ ...d, items: d.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));

  const moveItem = (i: number, dir: -1 | 1) =>
    setDraft((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.items.length) return d;
      const items = [...d.items];
      [items[i], items[j]] = [items[j], items[i]];
      return { ...d, items };
    });

  const removeItem = (i: number) => setDraft((d) => ({ ...d, items: d.items.filter((_, j) => j !== i) }));

  const addItem = (kind: OnboardingKind) => setDraft((d) => ({ ...d, items: [...d.items, emptyItem(kind)] }));

  function loadStandard() {
    if (draft.items.length > 0 && !window.confirm("Replace the current items with the standard checklist? Nothing is saved until you save.")) return;
    setDraft((d) => ({
      ...d,
      name: d.name.trim() ? d.name : "Standard onboarding checklist",
      items: standardChecklist(),
    }));
    setErrors(emptyErrors());
  }

  async function save() {
    const result = validateDraft(draft);
    if (!result.ok) {
      setErrors(result.errors);
      setSaveError("");
      return;
    }
    setErrors(emptyErrors());
    setBusy(true);
    setSaveError("");
    try {
      const id = await saveTemplate(templateId, result.name, result.isDefault, result.items);
      onSaved(id);
    } catch (e) {
      setSaveError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!templateId) return;
    if (!window.confirm(`Delete the template "${draft.name || "untitled"}"? Onboarding cases that already started keep their own copy of the items.`)) return;
    setBusy(true);
    setSaveError("");
    try {
      await deleteTemplate(templateId);
      onDeleted();
    } catch (e) {
      setSaveError((e as Error).message);
      setBusy(false);
    }
  }

  const full = draft.items.length >= MAX_ITEMS;
  const problems = countErrors(errors);

  return (
    <div className="space-y-4">
      <Card className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={labelCls}>
            <span>Template name</span>
            <input
              className={inputCls}
              value={draft.name}
              maxLength={80}
              disabled={busy}
              placeholder="Standard onboarding"
              aria-invalid={errors.form.length > 0 ? true : undefined}
              onChange={(e) => setDraft((d) => ({ ...d, name: e.target.value }))}
            />
          </label>
          <label className="flex items-center gap-2 self-end text-sm">
            <input
              type="checkbox"
              className="h-4 w-4 accent-accent"
              checked={draft.isDefault}
              disabled={busy}
              onChange={(e) => setDraft((d) => ({ ...d, isDefault: e.target.checked }))}
            />
            <span>Default for new hires (used when a candidate is selected)</span>
          </label>
        </div>
        {errors.form.map((msg, i) => (
          <p key={`${i}-${msg}`} role="alert" className="text-xs text-bad">{msg}</p>
        ))}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted">
          ITEMS ({draft.items.length} of {MAX_ITEMS})
        </h3>
        <button type="button" className={smallBtnCls} disabled={busy} onClick={loadStandard}>
          Load standard checklist
        </button>
      </div>

      {draft.items.length === 0 && (
        <Card>
          <p className="text-sm text-muted">No items yet. Add one below, or load the standard checklist to start from a preset.</p>
        </Card>
      )}

      {draft.items.map((item, i) => (
        <TemplateItemEditor
          key={item.uid}
          item={item}
          index={i}
          count={draft.items.length}
          errors={errors.items[i] ?? []}
          fieldErrors={fieldErrorsFor(errors, i)}
          disabled={busy}
          onChange={(patch) => updateItem(i, patch)}
          onMove={(dir) => moveItem(i, dir)}
          onRemove={() => removeItem(i)}
        />
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted">Add item:</span>
        {ONBOARDING_KINDS.map((k) => (
          <button key={k} type="button" className={smallBtnCls} disabled={busy || full} onClick={() => addItem(k)}>
            + {KIND_LABEL[k]}
          </button>
        ))}
        {full && <span className="text-xs text-muted">Maximum {MAX_ITEMS} items.</span>}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div className="space-y-1">
          {problems > 0 && (
            <p role="alert" className="text-sm text-bad">
              Fix the {problems} highlighted {problems === 1 ? "problem" : "problems"} before saving.
            </p>
          )}
          {saveError && <p role="alert" className="text-sm text-bad">{saveError}</p>}
        </div>
        <div className="flex gap-2">
          {templateId && (
            <Btn variant="ghost" className="text-bad" disabled={busy} onClick={() => void remove()}>
              Delete template
            </Btn>
          )}
          <Btn variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save template"}
          </Btn>
        </div>
      </div>
    </div>
  );
}

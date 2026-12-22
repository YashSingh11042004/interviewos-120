// Editor state for onboarding templates, and the conversion to and from the saved shape.
// Validation reuses templateSchema and validateFieldDefinitions so the rules match the rest of the app.
import type { TemplateItemPayload, TemplateWithItems } from "@/lib/hiring/api";
import { validateFieldDefinitions } from "@/lib/hiring/domain";
import { templateSchema } from "@/lib/hiring/schemas";
import type { FieldType, OnboardingField, OnboardingKind } from "@/lib/hiring/types";

export const MAX_ITEMS = 60;

export interface DraftField {
  uid: string;
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  /** Comma separated. Only used when type is select. */
  optionsText: string;
}

export interface DraftItem {
  uid: string;
  kind: OnboardingKind;
  title: string;
  description: string;
  required: boolean;
  /** Text so that an empty box can mean "no due date". */
  dueDays: string;
  fields: DraftField[];
}

export interface DraftTemplate {
  name: string;
  isDefault: boolean;
  items: DraftItem[];
}

/** Item-level messages by item index. Field-level messages keyed "itemIndex.fieldIndex". */
export interface DraftErrors {
  form: string[];
  items: Record<number, string[]>;
  fields: Record<string, string>;
}

export type DraftResult =
  | { ok: true; name: string; isDefault: boolean; items: TemplateItemPayload[] }
  | { ok: false; errors: DraftErrors };

let seq = 0;
export function newUid(): string {
  seq += 1;
  return `draft-${seq}`;
}

export function emptyErrors(): DraftErrors {
  return { form: [], items: {}, fields: {} };
}

export function countErrors(e: DraftErrors): number {
  return e.form.length + Object.values(e.items).reduce((n, m) => n + m.length, 0) + Object.keys(e.fields).length;
}

export function emptyField(): DraftField {
  return { uid: newUid(), key: "", label: "", type: "text", required: false, optionsText: "" };
}

export function emptyItem(kind: OnboardingKind): DraftItem {
  return {
    uid: newUid(),
    kind,
    title: "",
    description: "",
    required: true,
    dueDays: "",
    fields: kind === "form" ? [emptyField()] : [],
  };
}

export function splitOptions(text: string): string[] {
  const out: string[] = [];
  for (const part of text.split(",")) {
    const s = part.trim();
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

export function toOnboardingField(f: DraftField): OnboardingField {
  const base = { key: f.key.trim(), label: f.label.trim(), type: f.type, required: f.required };
  return f.type === "select" ? { ...base, options: splitOptions(f.optionsText) } : base;
}

export function draftFromTemplate(t: TemplateWithItems | null): DraftTemplate {
  if (!t) return { name: "", isDefault: false, items: [] };
  return {
    name: t.name,
    isDefault: t.is_default,
    items: t.items.map((it) => ({
      uid: newUid(),
      kind: it.kind,
      title: it.title,
      description: it.description,
      required: it.required,
      dueDays: it.due_days == null ? "" : String(it.due_days),
      fields: it.fields.map((f) => ({
        uid: newUid(),
        key: f.key,
        label: f.label,
        type: f.type,
        required: f.required,
        optionsText: (f.options ?? []).join(", "),
      })),
    })),
  };
}

function textField(key: string, label: string): DraftField {
  return { uid: newUid(), key, label, type: "text", required: true, optionsText: "" };
}

/** The starter checklist behind the "Load standard checklist" button. Preset only: nothing is saved until the user saves. */
export function standardChecklist(): DraftItem[] {
  return [
    {
      ...emptyItem("document"),
      title: "ID proof",
      description: "Share a link to a clear scan or photo of a government-issued photo ID.",
      dueDays: "7",
    },
    {
      ...emptyItem("form"),
      title: "Bank details",
      description: "Used for salary payments.",
      dueDays: "7",
      fields: [
        textField("account_holder", "Account holder name"),
        textField("account_number", "Account number"),
        textField("ifsc", "IFSC code"),
      ],
    },
    {
      ...emptyItem("form"),
      title: "Emergency contact",
      description: "Someone we can contact in an emergency.",
      dueDays: "7",
      fields: [
        textField("contact_name", "Contact name"),
        textField("contact_relation", "Relationship"),
        textField("contact_phone", "Phone number"),
      ],
    },
    {
      ...emptyItem("acknowledgement"),
      title: "Policy acknowledgement",
      description: "I have read and agree to the company policies.",
      dueDays: "3",
    },
    {
      ...emptyItem("acknowledgement"),
      title: "Background check consent",
      description: "I consent to a background verification check as part of onboarding.",
      dueDays: "3",
    },
  ];
}

/** Parses the due-days box. Returns null for blank, a number when valid, or "invalid". */
function parseDue(text: string): number | null | "invalid" {
  const d = text.trim();
  if (d === "") return null;
  if (!/^\d+$/.test(d)) return "invalid";
  const n = Number(d);
  return n <= 365 ? n : "invalid";
}

function addItemError(errors: DraftErrors, index: number, message: string) {
  errors.items[index] = [...(errors.items[index] ?? []), message];
}

/** Maps one zod issue path to the matching editor location. */
function placeIssue(errors: DraftErrors, path: readonly PropertyKey[], message: string) {
  const [root, index, section, fieldIndex] = path;
  if (root !== "items" || typeof index !== "number") {
    errors.form.push(message);
    return;
  }
  if (section === "fields" && typeof fieldIndex === "number") {
    const k = `${index}.${fieldIndex}`;
    errors.fields[k] = errors.fields[k] ? `${errors.fields[k]} ${message}` : message;
    return;
  }
  addItemError(errors, index, message);
}

export function validateDraft(draft: DraftTemplate): DraftResult {
  const errors = emptyErrors();
  const itemsInput = draft.items.map((it, i) => {
    const due = parseDue(it.dueDays);
    if (due === "invalid") addItemError(errors, i, "Due days must be a whole number from 0 to 365");
    if (it.kind === "form" && it.fields.length === 0) addItemError(errors, i, "Add at least one field to this form");
    return {
      kind: it.kind,
      title: it.title,
      description: it.description,
      required: it.required,
      due_days: due === "invalid" ? null : due,
      fields: it.kind === "form" ? it.fields.map(toOnboardingField) : [],
    };
  });

  const parsed = templateSchema.safeParse({ name: draft.name, is_default: draft.isDefault, items: itemsInput });
  if (!parsed.success) {
    for (const issue of parsed.error.issues) placeIssue(errors, issue.path, issue.message);
  }

  itemsInput.forEach((item, i) => {
    if (item.kind !== "form") return;
    const fieldErrors = validateFieldDefinitions(item.fields);
    for (const [j, msg] of Object.entries(fieldErrors)) errors.fields[`${i}.${j}`] = msg;
  });

  if (countErrors(errors) > 0 || !parsed.success) return { ok: false, errors };
  return { ok: true, name: parsed.data.name, isDefault: parsed.data.is_default, items: parsed.data.items };
}

/** Field errors for one item, keyed by field index, for the FieldEditor. */
export function fieldErrorsFor(errors: DraftErrors, itemIndex: number): Record<number, string> {
  const out: Record<number, string> = {};
  const prefix = `${itemIndex}.`;
  for (const [k, msg] of Object.entries(errors.fields)) {
    if (k.startsWith(prefix)) out[Number(k.slice(prefix.length))] = msg;
  }
  return out;
}

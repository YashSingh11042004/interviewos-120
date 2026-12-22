// Labels and date helpers shared by the onboarding screens.
import type { CaseStatus, FieldType, ItemStatus, OnboardingKind } from "@/lib/hiring/types";

export const KIND_LABEL: Record<OnboardingKind, string> = {
  form: "Form",
  document: "Document",
  acknowledgement: "Acknowledgement",
  task: "Task",
};

export const FIELD_TYPE_LABEL: Record<FieldType, string> = {
  text: "Short text",
  textarea: "Long text",
  number: "Number",
  date: "Date",
  select: "Dropdown",
  checkbox: "Checkbox (confirm)",
  url: "Link (http/https)",
};

export const ITEM_STATUS_LABEL: Record<ItemStatus, string> = {
  pending: "Pending",
  submitted: "Waiting for review",
  approved: "Approved",
  rejected: "Rejected",
};

export const CASE_STATUS_LABEL: Record<CaseStatus, string> = {
  active: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
};

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Formats a timestamp or a YYYY-MM-DD date for display. Date-only values are not shifted by the time zone. */
export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(DATE_ONLY.test(value) ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

/** Today's local date as YYYY-MM-DD, comparable with due_on values. */
export function todayIso(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isOverdue(dueOn: string | null, today: string = todayIso()): boolean {
  return dueOn !== null && dueOn < today;
}

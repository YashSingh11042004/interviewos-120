"use client";
import { CASE_STATUS_LABEL, ITEM_STATUS_LABEL } from "./format";
import type { CaseStatus, ItemStatus } from "@/lib/hiring/types";

const ITEM_TONE: Record<ItemStatus, string> = {
  pending: "bg-panel2 text-muted",
  submitted: "bg-accent/15 text-accent",
  approved: "bg-good/15 text-good",
  rejected: "bg-bad/15 text-bad",
};

const CASE_TONE: Record<CaseStatus, string> = {
  active: "bg-accent/15 text-accent",
  completed: "bg-good/15 text-good",
  cancelled: "bg-bad/15 text-bad",
};

function Chip({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>
      {children}
    </span>
  );
}

export function ItemStatusChip({ status }: { status: ItemStatus }) {
  return <Chip tone={ITEM_TONE[status]}>{ITEM_STATUS_LABEL[status]}</Chip>;
}

export function CaseStatusChip({ status }: { status: CaseStatus }) {
  return <Chip tone={CASE_TONE[status]}>{CASE_STATUS_LABEL[status]}</Chip>;
}

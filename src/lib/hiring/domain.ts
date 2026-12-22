// Pure hiring rules shared by the UI. The database is authoritative (see docs/hiring-platform.md §5-§9);
// everything here mirrors it so the UI can show the right buttons and errors before a round trip.
import type {
  Incentive,
  IncentiveStatus,
  ItemStatus,
  OnboardingField,
  OnboardingItem,
  Stage,
} from "./types";

export type Actor = "recruiter" | "candidate";

export const STAGE_LABEL: Record<Stage, string> = {
  submitted: "Submitted",
  screening: "Screening",
  interview: "Interview",
  selected: "Selected",
  joined: "Joined",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

/** Columns shown on the pipeline board, left to right. Rejected and withdrawn are shown as a separate list. */
export const PIPELINE_COLUMNS: Stage[] = ["submitted", "screening", "interview", "selected", "joined"];

const TRANSITIONS: Record<Stage, { to: Stage; actor: Actor }[]> = {
  submitted: [
    { to: "screening", actor: "recruiter" },
    { to: "rejected", actor: "recruiter" },
    { to: "withdrawn", actor: "candidate" },
    { to: "withdrawn", actor: "recruiter" },
  ],
  screening: [
    { to: "interview", actor: "recruiter" },
    { to: "rejected", actor: "recruiter" },
    { to: "withdrawn", actor: "candidate" },
  ],
  interview: [
    { to: "selected", actor: "recruiter" },
    { to: "rejected", actor: "recruiter" },
    { to: "withdrawn", actor: "candidate" },
  ],
  selected: [
    { to: "joined", actor: "recruiter" },
    { to: "rejected", actor: "recruiter" },
    { to: "withdrawn", actor: "candidate" },
  ],
  joined: [],
  rejected: [],
  withdrawn: [],
};

export const isTerminal = (s: Stage) => TRANSITIONS[s].length === 0;

/** Stages the given actor may move a submission to from `from`. Does not check onboarding completion for `joined`. */
export function allowedNextStages(from: Stage, actor: Actor): Stage[] {
  const out = TRANSITIONS[from].filter((t) => t.actor === actor).map((t) => t.to);
  return [...new Set(out)];
}

export function canTransition(from: Stage, to: Stage, actor: Actor): boolean {
  return TRANSITIONS[from].some((t) => t.to === to && t.actor === actor);
}

/** Matches the SQL message shape so the UI can show the same wording either way. */
export function transitionError(from: Stage, to: Stage): string {
  return `Invalid transition: ${from} → ${to}`;
}

export type IncentiveAction = "make_payable" | "approve" | "pay" | "void";

const INCENTIVE_TRANSITIONS: Record<IncentiveAction, { from: IncentiveStatus[]; to: IncentiveStatus }> = {
  make_payable: { from: ["pending"], to: "payable" },
  approve: { from: ["payable"], to: "approved" },
  pay: { from: ["approved"], to: "paid" },
  void: { from: ["pending", "payable", "approved"], to: "void" },
};

/** Owner-only actions. `pay` additionally requires a payment reference (checked by `canPayIncentive`). */
export function nextIncentiveStatus(current: IncentiveStatus, action: IncentiveAction): IncentiveStatus | null {
  const rule = INCENTIVE_TRANSITIONS[action];
  return rule.from.includes(current) ? rule.to : null;
}

export function canPayIncentive(current: IncentiveStatus, reference: string | null | undefined): boolean {
  return nextIncentiveStatus(current, "pay") !== null && !!reference?.trim();
}

export function incentiveTotals(list: Pick<Incentive, "status" | "amount_inr">[]) {
  const sum = (st: IncentiveStatus[]) => list.filter((i) => st.includes(i.status)).reduce((n, i) => n + i.amount_inr, 0);
  return {
    pending: sum(["pending"]),
    payable: sum(["payable"]),
    approved: sum(["approved"]),
    paid: sum(["paid"]),
  };
}

export interface OnboardingProgress {
  total: number;
  requiredTotal: number;
  approved: number;
  submitted: number;
  rejected: number;
  pending: number;
  /** True when every required item is approved (an empty checklist is complete). */
  complete: boolean;
  percent: number;
}

export function onboardingProgress(items: Pick<OnboardingItem, "required" | "status">[]): OnboardingProgress {
  const count = (st: ItemStatus) => items.filter((i) => i.status === st).length;
  const requiredTotal = items.filter((i) => i.required).length;
  const requiredApproved = items.filter((i) => i.required && i.status === "approved").length;
  const approved = count("approved");
  return {
    total: items.length,
    requiredTotal,
    approved,
    submitted: count("submitted"),
    rejected: count("rejected"),
    pending: count("pending"),
    complete: requiredApproved === requiredTotal,
    percent: items.length === 0 ? 100 : Math.round((approved / items.length) * 100),
  };
}

const URL_RE = /^https?:\/\/\S+$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isBlank(v: unknown): boolean {
  return v === undefined || v === null || (typeof v === "string" && v.trim() === "");
}

/** Field-level validation for a single form value. Returns an error message or null. */
export function validateField(field: OnboardingField, value: unknown): string | null {
  if (field.type === "checkbox") {
    return field.required && value !== true ? `${field.label} must be confirmed` : null;
  }
  if (isBlank(value)) return field.required ? `${field.label} is required` : null;
  const s = String(value).trim();
  switch (field.type) {
    case "number":
      return Number.isFinite(Number(s)) ? null : `${field.label} must be a number`;
    case "date":
      return DATE_RE.test(s) && !Number.isNaN(Date.parse(s)) ? null : `${field.label} must be a valid date`;
    case "url":
      return URL_RE.test(s) ? null : `${field.label} must be an http(s) link`;
    case "select":
      return field.options?.includes(s) ? null : `${field.label} must be one of the listed options`;
    default:
      return null;
  }
}

/**
 * Validates what a candidate is about to submit for one onboarding item.
 * Returns a map of field key (or "_item" for item-level problems) to message. Empty map = valid.
 * Mirrors the SQL rules in docs/hiring-platform.md §6.
 */
export function validateItemResponse(
  item: Pick<OnboardingItem, "kind" | "fields">,
  response: Record<string, unknown>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (item.kind === "form") {
    for (const f of item.fields) {
      const msg = validateField(f, response[f.key]);
      if (msg) errors[f.key] = msg;
    }
  } else if (item.kind === "document") {
    const url = typeof response.url === "string" ? response.url.trim() : "";
    if (!URL_RE.test(url)) errors._item = "Paste a link (http or https) to the document";
  } else if (item.kind === "acknowledgement") {
    if (response.acknowledged !== true) errors._item = "Tick the acknowledgement to continue";
  }
  return errors;
}

/** Validates a field list an HR user is about to save as part of a template. */
export function validateFieldDefinitions(fields: OnboardingField[]): Record<number, string> {
  const errors: Record<number, string> = {};
  const seen = new Set<string>();
  fields.forEach((f, i) => {
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(f.key)) errors[i] = "Key must be lower_snake_case, 2-40 characters";
    else if (seen.has(f.key)) errors[i] = "Key must be unique within the form";
    else if (f.type === "select" && (!f.options || f.options.length === 0)) errors[i] = "Select fields need at least one option";
    seen.add(f.key);
  });
  return errors;
}

/** Turns free text ("React, node.js,  SQL") into a normalised skill list. */
export function normalizeSkills(input: string | string[]): string[] {
  const parts = Array.isArray(input) ? input : input.split(/[,\n]/);
  const out: string[] = [];
  for (const p of parts) {
    const s = p.trim().toLowerCase().replace(/\s+/g, " ");
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

/** Preview of the database's skill_match_pct(); the stored value is authoritative. */
export function skillMatchPct(candidateSkills: string[], openingSkills: string[]): number | null {
  const want = normalizeSkills(openingSkills);
  if (want.length === 0) return null;
  const have = new Set(normalizeSkills(candidateSkills));
  const hit = want.filter((s) => have.has(s)).length;
  return Math.round((100 * hit) / want.length);
}

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const formatINR = (amount: number) => inr.format(amount);

export function formatLPA(min: number | null | undefined, max: number | null | undefined): string {
  if (min == null && max == null) return "Not disclosed";
  if (min != null && max != null) return `${min}–${max} LPA`;
  return `${min ?? max} LPA`;
}

export function daysBetween(isoDate: string, today: Date = new Date()): number {
  const ms = Date.parse(isoDate) - today.getTime();
  return Math.ceil(ms / 86_400_000);
}

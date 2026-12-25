// Pure marketplace rules. These mirror the SQL in supabase/migrations/0006-0009; the database is authoritative.
// Keep this file free of I/O so it can be unit tested and used for instant UI feedback.

export const RECRUITER_STAGES = [
  "submitted", "shortlisted", "interview", "selected", "offer_accepted", "joined", "rejected", "withdrawn",
] as const;
export type RecruiterStage = (typeof RECRUITER_STAGES)[number];

export const STAGE_LABEL: Record<RecruiterStage, string> = {
  submitted: "Submitted",
  shortlisted: "Shortlisted",
  interview: "Interview",
  selected: "Selected",
  offer_accepted: "Offer accepted",
  joined: "Joined",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

const COMPANY_MOVES: Record<string, RecruiterStage[]> = {
  submitted: ["shortlisted", "rejected"],
  shortlisted: ["interview", "rejected"],
  interview: ["selected", "rejected"],
  selected: ["offer_accepted", "rejected"],
  offer_accepted: ["joined", "rejected"],
};

/** Stages a company member may move a submission to next. */
export function companyNextStages(from: RecruiterStage): RecruiterStage[] {
  return COMPANY_MOVES[from] ?? [];
}

/** A recruiter may withdraw any submission that has not reached a final stage. */
export function canRecruiterWithdraw(stage: RecruiterStage): boolean {
  return !["joined", "rejected", "withdrawn"].includes(stage);
}

export const BONUS_STATUSES = ["pending", "eligible", "approved", "paid", "disputed", "void"] as const;
export type BonusStatus = (typeof BONUS_STATUSES)[number];

export const BONUS_LABEL: Record<BonusStatus, string> = {
  pending: "Pending",
  eligible: "Eligible",
  approved: "Approved",
  paid: "Paid",
  disputed: "Disputed",
  void: "Void",
};

/** Bonus amount in INR. Percentage bonuses use the agreed annual CTC (LPA) at offer; fixed ones are direct. */
export function bonusAmountInr(
  bonus: { type: "fixed" | "percentage"; fixedInr?: number | null; percent?: number | null },
  agreedCtcLpa: number | null,
): number {
  if (bonus.type === "fixed") return Math.max(0, Math.round(bonus.fixedInr ?? 0));
  if (agreedCtcLpa == null || agreedCtcLpa <= 0 || bonus.percent == null) return 0;
  return Math.round((bonus.percent / 100) * agreedCtcLpa * 100000);
}

/** Bonus transitions the owner may perform. Mirrors confirm_bonus. */
export function nextBonusAction(status: BonusStatus): "approve" | "pay" | null {
  if (status === "eligible") return "approve";
  if (status === "approved") return "pay";
  return null;
}

export function canDisputeBonus(status: BonusStatus): boolean {
  return status === "pending" || status === "eligible" || status === "approved";
}

export const PROJECT_STATUSES = [
  "draft", "published", "paused", "closed", "awarded", "accepted", "in_progress",
  "in_review", "completed", "cancelled", "disputed",
] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  draft: "Draft",
  published: "Published",
  paused: "Paused",
  closed: "Closed",
  awarded: "Awarded (offer pending)",
  accepted: "Accepted",
  in_progress: "In progress",
  in_review: "Under review",
  completed: "Completed",
  cancelled: "Cancelled",
  disputed: "Disputed",
};

/**
 * Presentational stage for the client. Proposal review stages are derived from data, not stored:
 * receiving proposals -> under review -> shortlisted -> meeting -> negotiation -> awarded -> accepted -> ...
 */
export function projectDisplayStage(input: {
  status: ProjectStatus;
  proposals: number;
  shortlisted: number;
  scheduledMeetings: number;
  pendingRevisionRequests: number;
}): string {
  if (input.status !== "published" && input.status !== "paused") return PROJECT_STATUS_LABEL[input.status];
  if (input.proposals === 0) return "Receiving proposals";
  if (input.scheduledMeetings > 0) return "Meeting";
  if (input.pendingRevisionRequests > 0) return "Negotiation";
  if (input.shortlisted > 0) return "Shortlisted";
  return "Under review";
}

export const MAX_PROPOSAL_REVISIONS = 10;

/** Whether a company may save a proposal right now. Mirrors save_proposal. */
export function canSaveProposal(input: {
  projectStatus: ProjectStatus;
  proposalStatus: "none" | "draft" | "submitted" | "shortlisted" | "rejected" | "withdrawn" | "awarded" | "not_selected";
  deadlineIso: string | null;
  revision: number;
  now: Date;
}): { ok: boolean; reason?: string } {
  if (input.projectStatus !== "published" && input.projectStatus !== "paused") {
    return { ok: false, reason: "This project is not accepting proposals" };
  }
  if (input.proposalStatus === "none" || input.proposalStatus === "draft") return { ok: true };
  if (input.proposalStatus === "submitted" || input.proposalStatus === "shortlisted") {
    if (input.deadlineIso && new Date(input.deadlineIso) <= input.now) {
      return { ok: false, reason: "The proposal deadline has passed; revisions are closed" };
    }
    if (input.revision >= MAX_PROPOSAL_REVISIONS) return { ok: false, reason: "Revision limit reached" };
    return { ok: true };
  }
  return { ok: false, reason: "This proposal can no longer be changed" };
}

/** Milestone amounts must add up to the proposed price (within one paisa). */
export function milestonesMatchPrice(price: number, milestones: { amount: number }[]): boolean {
  if (milestones.length === 0) return true;
  const total = milestones.reduce((sum, m) => sum + (Number(m.amount) || 0), 0);
  return Math.abs(total - price) <= 0.01;
}

export const PROJECT_REVIEW_KEYS = {
  client: ["quality", "communication", "technical", "timeliness", "professionalism"],
  company: ["clarity", "communication", "cooperation", "payment_reliability"],
} as const;

/** Client reviews a company; company reviews a client. Every dimension is 1 to 5 and the overall is 1 to 5. */
export function validateReviewScores(
  side: "client" | "company",
  scores: Record<string, number>,
  overall: number,
): string | null {
  if (!Number.isInteger(overall) || overall < 1 || overall > 5) return "Overall rating must be between 1 and 5";
  for (const key of PROJECT_REVIEW_KEYS[side]) {
    const v = scores[key];
    if (typeof v !== "number" || !Number.isFinite(v) || v < 1 || v > 5) {
      return `Rate "${key.replace(/_/g, " ")}" from 1 to 5`;
    }
  }
  return null;
}

export type MeetingStatus = "requested" | "proposed" | "scheduled" | "declined" | "cancelled" | "completed";

/** Who must respond to a meeting right now (null when nobody needs to). */
export function meetingResponder(status: MeetingStatus, proposedBy: "client" | "company"): "client" | "company" | null {
  if (status !== "requested" && status !== "proposed") return null;
  return proposedBy === "client" ? "company" : "client";
}

export function meetingActionsFor(
  status: MeetingStatus,
  side: "client" | "company",
  proposedBy: "client" | "company",
  scheduledAt: Date,
  now: Date,
): string[] {
  if (status === "requested" || status === "proposed") {
    const responder = meetingResponder(status, proposedBy);
    if (responder !== side) return [];
    return ["accept", "propose", "decline"];
  }
  if (status === "scheduled") {
    if (scheduledAt <= now) return ["complete", "cancel"];
    return ["cancel"];
  }
  return [];
}

export const CANDIDATE_CONSENT_STATUSES = ["none", "pending", "granted", "declined", "withdrawn"] as const;
export type ConsentStatus = (typeof CANDIDATE_CONSENT_STATUSES)[number];

/** A candidate can be submitted only with consent granted and an email to match duplicates against. */
export function canSubmitCandidate(consent: ConsentStatus, email: string | null): string | null {
  if (consent !== "granted") return "The candidate has not consented to be submitted";
  if (!email) return "Candidate email is required for submission";
  return null;
}

/** Duplicate identity used across recruiters (mirrors candidate_key in the database). */
export function candidateKey(email: string): string {
  return `email:${email.trim().toLowerCase()}`;
}

export const PROJECT_CATEGORIES = [
  "web_app", "mobile_app", "data_ai", "ml_model", "devops_cloud", "integration", "consulting", "other",
] as const;
export const CATEGORY_LABEL: Record<(typeof PROJECT_CATEGORIES)[number], string> = {
  web_app: "Web application",
  mobile_app: "Mobile application",
  data_ai: "Data and analytics",
  ml_model: "Machine learning model",
  devops_cloud: "DevOps and cloud",
  integration: "Integration",
  consulting: "Consulting",
  other: "Other",
};

export const CURRENCIES = ["INR", "USD", "EUR", "GBP"] as const;

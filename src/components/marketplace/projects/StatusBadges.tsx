"use client";
import { Badge, type BadgeTone } from "@/components/portal/hr/shared";
import { PROJECT_STATUS_LABEL, type ProjectStatus, type MeetingStatus } from "@/lib/marketplace/domain";

const PROJECT_TONE: Record<ProjectStatus, BadgeTone> = {
  draft: "muted", published: "accent", paused: "warn", closed: "muted", awarded: "warn", accepted: "good",
  in_progress: "accent", in_review: "warn", completed: "good", cancelled: "bad", disputed: "bad",
};

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge tone={PROJECT_TONE[status]}>{PROJECT_STATUS_LABEL[status]}</Badge>;
}

const PROPOSAL_TONE: Record<string, BadgeTone> = {
  draft: "muted", submitted: "accent", shortlisted: "good", rejected: "bad", withdrawn: "muted",
  awarded: "good", not_selected: "muted",
};
const PROPOSAL_LABEL: Record<string, string> = {
  draft: "Draft", submitted: "Submitted", shortlisted: "Shortlisted", rejected: "Rejected", withdrawn: "Withdrawn",
  awarded: "Awarded", not_selected: "Not selected",
};

export function ProposalStatusBadge({ status }: { status: string }) {
  return <Badge tone={PROPOSAL_TONE[status] ?? "muted"}>{PROPOSAL_LABEL[status] ?? status}</Badge>;
}

const MEETING_TONE: Record<MeetingStatus, BadgeTone> = {
  requested: "warn", proposed: "warn", scheduled: "good", declined: "bad", cancelled: "muted", completed: "accent",
};
const MEETING_LABEL: Record<MeetingStatus, string> = {
  requested: "Requested", proposed: "New time proposed", scheduled: "Scheduled", declined: "Declined",
  cancelled: "Cancelled", completed: "Completed",
};

export function MeetingStatusBadge({ status }: { status: MeetingStatus }) {
  return <Badge tone={MEETING_TONE[status]}>{MEETING_LABEL[status]}</Badge>;
}

export function VerificationBadge({ status }: { status: string }) {
  if (status === "verified") return <Badge tone="good">Verified</Badge>;
  if (status === "rejected") return <Badge tone="bad">Not verified</Badge>;
  return <Badge tone="warn">Pending verification</Badge>;
}

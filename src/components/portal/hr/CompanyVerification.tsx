"use client";
import type { Verification } from "@/lib/hiring/types";
import { Badge, type BadgeTone } from "./shared";

const COPY: Record<Verification, { label: string; tone: BadgeTone; text: string }> = {
  pending: {
    label: "Pending review",
    tone: "warn",
    text: "The platform is reviewing this company. You can prepare roles as drafts, but candidates cannot see or apply to a role until the company is verified.",
  },
  verified: {
    label: "Verified",
    tone: "good",
    text: "This company is verified. Open roles are visible to candidates, and candidates can apply.",
  },
  rejected: {
    label: "Rejected",
    tone: "bad",
    text: "The platform did not verify this company, so its roles cannot be published to candidates. Contact the platform admin to find out why and to request another review.",
  },
};

/** Badge plus a one-line explanation of what the status means for publishing roles. */
export function CompanyVerification({ status }: { status: Verification }) {
  const c = COPY[status];
  return (
    <div className="flex flex-wrap items-start gap-3">
      <Badge tone={c.tone}>{c.label}</Badge>
      <p className="min-w-0 flex-1 text-sm text-muted">{c.text}</p>
    </div>
  );
}

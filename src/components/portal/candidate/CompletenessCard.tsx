import Link from "next/link";
import { Card, H } from "@/components/ui";
import type { CandidateProfile } from "@/lib/hiring/types";
import { profileCompleteness } from "./profileCompleteness";

export function CompletenessCard({ profile }: { profile: CandidateProfile | null }) {
  const { items, percent } = profileCompleteness(profile);
  const missing = items.filter((i) => !i.done).length;
  return (
    <Card className="space-y-3">
      <H>Profile completeness</H>
      <div className="flex items-end justify-between gap-3">
        <span className="text-2xl font-semibold tabular-nums">{percent}%</span>
        <span className="text-xs text-muted">{missing === 0 ? "Complete" : `${missing} to go`}</span>
      </div>
      <div
        role="progressbar"
        aria-label="Profile completeness"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        className="h-2 overflow-hidden rounded-full bg-panel2"
      >
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${percent}%` }} />
      </div>
      <ul className="space-y-1 text-sm">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-2">
            <span aria-hidden="true" className={i.done ? "text-good" : "text-muted"}>{i.done ? "✓" : "○"}</span>
            <span className={i.done ? "" : "text-muted"}>{i.label}</span>
            <span className="sr-only">{i.done ? "(done)" : "(missing)"}</span>
          </li>
        ))}
      </ul>
      {missing > 0 && (
        <Link href="/portal/candidate/profile" className="inline-block text-sm font-semibold text-accent underline-offset-4 hover:underline">
          Complete your profile
        </Link>
      )}
    </Card>
  );
}

import type { CandidateProfile } from "@/lib/hiring/types";

export type CompletenessInput = Pick<
  CandidateProfile,
  "headline" | "summary" | "skills" | "years_experience" | "location" | "resume_url" | "linkedin_url" | "discoverable"
> | null;

export interface CompletenessItem {
  label: string;
  done: boolean;
}

/** Share of the profile recruiters rely on. Each item is worth the same. */
export function profileCompleteness(p: CompletenessInput): { items: CompletenessItem[]; percent: number } {
  const filled = (v: string | null | undefined) => !!v && v.trim().length > 0;
  const items: CompletenessItem[] = [
    { label: "Headline", done: filled(p?.headline) },
    { label: "Summary", done: filled(p?.summary) },
    { label: "Skills", done: (p?.skills.length ?? 0) > 0 },
    { label: "Years of experience", done: p?.years_experience != null },
    { label: "Location", done: filled(p?.location) },
    { label: "Resume or LinkedIn", done: filled(p?.resume_url) || filled(p?.linkedin_url) },
    { label: "Discoverable by recruiters", done: p?.discoverable === true },
  ];
  const doneCount = items.filter((i) => i.done).length;
  return { items, percent: Math.round((doneCount / items.length) * 100) };
}

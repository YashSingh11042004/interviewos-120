// Pure rules for the Resume Vault. The database repeats the critical ones (see migration 0010).
// Matching here is deterministic and explainable. It never changes a candidate's status.

export const RESUME_MIME_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
] as const;
export const RESUME_MAX_BYTES = 10 * 1024 * 1024;

export const AVAILABILITY_LABEL: Record<string, string> = {
  immediate: "Immediate",
  "2_weeks": "Within 2 weeks",
  "1_month": "Within 1 month",
  not_available: "Not available",
  unknown: "Not stated",
};

export function normalizeEmail(raw: string): string | null {
  const v = raw.trim().toLowerCase();
  return v === "" ? null : v;
}

/** Digits only. Returns null when the input has no digits. */
export function normalizePhoneDigits(raw: string): string | null {
  const digits = raw.replace(/[^0-9]/g, "");
  return digits === "" ? null : digits;
}

export function validateResumeFile(file: { type: string; size: number }): string | null {
  if (!(RESUME_MIME_TYPES as readonly string[]).includes(file.type)) return "Upload a PDF or DOCX resume";
  if (file.size <= 0) return "The file is empty";
  if (file.size > RESUME_MAX_BYTES) return "Resumes must be 10 MB or smaller";
  return null;
}

/** SHA-256 of a file in hex, used to refuse exact duplicate uploads for the same candidate. */
export async function sha256Hex(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const digest = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export interface MatchCandidate {
  skills: string[];
  total_experience_years: number | null;
  current_city: string | null;
  preferred_locations: string[];
  availability: string;
}

export interface MatchJob {
  skills: string[];
  min_years: number | null;
  max_years: number | null;
  location: string | null;
}

export interface MatchExplanation {
  requiredSkills: number;
  matchedSkills: string[];
  missingSkills: string[];
  /** Whole percentage of required skills present. Null when the job lists no skills. */
  skillCoverage: number | null;
  experience: "meets" | "below" | "above" | "unknown";
  location: "match" | "mismatch" | "unknown";
  availabilityNote: string;
  caveat: string;
}

/** Explains how a candidate's recorded data compares with a job. Uses only fields the recruiter recorded. */
export function explainMatch(candidate: MatchCandidate, job: MatchJob): MatchExplanation {
  const have = new Set(candidate.skills.map((s) => s.trim().toLowerCase()));
  const need = Array.from(new Set(job.skills.map((s) => s.trim().toLowerCase()).filter(Boolean)));
  const matchedSkills = need.filter((s) => have.has(s));
  const missingSkills = need.filter((s) => !have.has(s));
  const skillCoverage = need.length === 0 ? null : Math.round((matchedSkills.length / need.length) * 100);

  let experience: MatchExplanation["experience"] = "unknown";
  const years = candidate.total_experience_years;
  if (years != null) {
    if (job.min_years != null && years < job.min_years) experience = "below";
    else if (job.max_years != null && years > job.max_years) experience = "above";
    else experience = "meets";
  }

  let location: MatchExplanation["location"] = "unknown";
  if (job.location) {
    const want = job.location.trim().toLowerCase();
    const places = [candidate.current_city ?? "", ...candidate.preferred_locations].map((p) => p.trim().toLowerCase()).filter(Boolean);
    if (places.length > 0) location = places.some((p) => p.includes(want) || want.includes(p)) ? "match" : "mismatch";
  }

  const availabilityNote = AVAILABILITY_LABEL[candidate.availability] ?? "Not stated";
  return {
    requiredSkills: need.length,
    matchedSkills,
    missingSkills,
    skillCoverage,
    experience,
    location,
    availabilityNote,
    caveat:
      "Deterministic comparison of recorded fields only. It is a prompt for review, not a decision: " +
      "no candidate is rejected or ranked automatically.",
  };
}

// Extra data access for the freelance recruiter pages. Same conventions as ./api.ts.
import { client, unwrap } from "./api";
import type { CompanySubmissionCandidate } from "./api";

/** Company view of a consented candidate, including the resume path (the file itself is gated by storage rules). */
export type CompanyCandidateWithResume = CompanySubmissionCandidate & { resume_path: string | null };

export async function getCompanyCandidateWithResume(recruiterCandidateId: string): Promise<CompanyCandidateWithResume | null> {
  return unwrap(
    await client().from("company_submission_candidates").select("*").eq("recruiter_candidate_id", recruiterCandidateId).maybeSingle(),
  ) as CompanyCandidateWithResume | null;
}

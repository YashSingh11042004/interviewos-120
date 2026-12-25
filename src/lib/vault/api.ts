// Typed data access for the Resume Vault. Pages call these functions only.
// Writes go through RPCs (see supabase/migrations/0010_resume_vault.sql). Errors are readable messages.
import { BUCKET, client, orEmpty, safeName, unwrap, type Res } from "@/lib/marketplace/api";

export interface VaultCandidateRow {
  id: string;
  full_name: string;
  current_title: string | null;
  current_city: string | null;
  total_experience_years: number | null;
  skills: string[];
  availability: string;
  consent_status: "not_recorded" | "granted" | "withdrawn";
  tags: string[];
  profile_completeness: number;
  source: string;
  updated_at: string;
  total_count: number;
}

export interface VaultCandidate {
  id: string;
  company_id: string;
  assigned_recruiter_id: string | null;
  full_name: string;
  email: string | null;
  phone_digits: string | null;
  current_city: string | null;
  preferred_locations: string[];
  current_title: string | null;
  desired_titles: string[];
  total_experience_years: number | null;
  relevant_experience_years: number | null;
  current_company: string | null;
  education: string | null;
  certifications: string[];
  skills: string[];
  notice_period_days: number | null;
  availability: string;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  source: string;
  tags: string[];
  internal_notes: string;
  consent_status: "not_recorded" | "granted" | "withdrawn";
  consent_basis: string | null;
  consent_recorded_at: string | null;
  status: "active" | "merged";
  merged_into_id: string | null;
  profile_completeness: number;
  updated_at: string;
}

export interface ResumeVersion {
  id: string;
  version: number;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256: string;
  storage_path: string;
  is_latest: boolean;
  created_at: string;
}

export interface CandidateEvent {
  id: number;
  kind: string;
  body: string;
  actor_id: string | null;
  created_at: string;
}

export interface DuplicateMatch {
  candidate_id: string;
  full_name: string;
  current_title: string | null;
  matched_on: "email" | "phone";
  status: string;
}

export interface VaultSearch {
  q?: string;
  skills_all?: string[];
  skills_any?: string[];
  min_years?: number;
  max_years?: number;
  location?: string;
  availability?: string;
  tag?: string;
  consent?: string;
}

/** Payload accepted by save_company_candidate. Compensation keys are only sent by the owner or assigned recruiter. */
export type VaultCandidateInput = Partial<{
  full_name: string;
  email: string;
  phone: string;
  current_city: string;
  preferred_locations: string[];
  current_title: string;
  desired_titles: string[];
  total_experience_years: number | null;
  relevant_experience_years: number | null;
  current_company: string;
  education: string;
  certifications: string[];
  skills: string[];
  notice_period_days: number | null;
  availability: string;
  linkedin_url: string;
  github_url: string;
  portfolio_url: string;
  source: string;
  tags: string[];
  internal_notes: string;
  current_ctc_lpa: number | null;
  expected_ctc_lpa: number | null;
}>;

export async function findVaultDuplicates(email: string | null, phone: string | null): Promise<DuplicateMatch[]> {
  if (!email && !phone) return [];
  return orEmpty(await client().rpc("find_company_duplicates", { p_email: email, p_phone: phone }) as unknown as Res<DuplicateMatch[]>);
}

export async function saveVaultCandidate(id: string | null, input: VaultCandidateInput, keepSeparateReason: string | null): Promise<string> {
  return unwrap(await client().rpc("save_company_candidate", { p_candidate: id, p: input, p_keep_separate_reason: keepSeparateReason }) as Res<string>);
}

export async function getVaultCandidate(id: string): Promise<VaultCandidate | null> {
  return unwrap(await client().from("company_candidates").select("*").eq("id", id).maybeSingle()) as VaultCandidate | null;
}

/** Compensation is only returned to the owner or the assigned recruiter (enforced by RLS). */
export async function getVaultCompensation(candidateId: string): Promise<{ current_ctc_lpa: number | null; expected_ctc_lpa: number | null } | null> {
  return unwrap(await client().from("company_candidate_compensation").select("current_ctc_lpa, expected_ctc_lpa").eq("candidate_id", candidateId).maybeSingle()) as
    | { current_ctc_lpa: number | null; expected_ctc_lpa: number | null }
    | null;
}

export async function listResumeVersions(candidateId: string): Promise<ResumeVersion[]> {
  return orEmpty(await client().from("resume_documents").select("id, version, file_name, mime_type, size_bytes, sha256, storage_path, is_latest, created_at").eq("candidate_id", candidateId).order("version", { ascending: false })) as ResumeVersion[];
}

/** Uploads a resume into the private bucket under vault/<company>/<candidate>/ and records the version. */
export async function uploadResumeVersion(companyId: string, candidateId: string, file: File, sha256: string): Promise<number> {
  const path = `vault/${companyId}/${candidateId}/${Date.now()}-${safeName(file.name)}`;
  const up = await client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new Error(up.error.message);
  return unwrap(await client().rpc("register_resume_version", {
    p_candidate: candidateId, p_path: path, p_name: file.name, p_mime: file.type, p_size: file.size, p_sha256: sha256,
  }) as Res<number>);
}

export async function signedResumeUrl(path: string, seconds = 300): Promise<string> {
  const res = await client().storage.from(BUCKET).createSignedUrl(path, seconds);
  if (res.error || !res.data) throw new Error(res.error?.message ?? "Could not open the resume");
  return res.data.signedUrl;
}

export async function setVaultConsent(candidateId: string, status: "granted" | "withdrawn", basis: string) {
  unwrap(await client().rpc("set_candidate_consent", { p_candidate: candidateId, p_status: status, p_basis: basis }) as Res<unknown>);
}

export async function mergeVaultCandidates(keepId: string, mergeId: string, reason: string) {
  unwrap(await client().rpc("merge_company_candidates", { p_keep: keepId, p_merge: mergeId, p_reason: reason }) as Res<unknown>);
}

export async function searchVault(filters: VaultSearch, sort: string, page: number, pageSize = 20): Promise<VaultCandidateRow[]> {
  return orEmpty(await client().rpc("search_company_candidates", { p_filters: filters, p_sort: sort, p_page: page, p_page_size: pageSize }) as unknown as Res<VaultCandidateRow[]>);
}

export async function listVaultEvents(candidateId: string): Promise<CandidateEvent[]> {
  return orEmpty(await client().from("candidate_events").select("id, kind, body, actor_id, created_at").eq("candidate_id", candidateId).order("id", { ascending: false })) as CandidateEvent[];
}

/** Open job openings of the caller's company, used for the match explanation. */
export async function listCompanyOpenJobs(companyId: string) {
  return orEmpty(await client().from("job_openings").select("id, title, skills, min_years, max_years, location, status").eq("company_id", companyId).in("status", ["open", "draft", "paused"]).order("title")) as {
    id: string; title: string; skills: string[]; min_years: number | null; max_years: number | null; location: string | null; status: string;
  }[];
}

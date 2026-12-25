// Typed data access for the marketplace. Pages call these functions only.
// Every function throws Error(message) on failure; RPC messages are readable and shown to users as-is.
import { getSupabase } from "@/lib/supabase/client";
import type { BonusStatus, ConsentStatus, MeetingStatus, ProjectStatus, RecruiterStage } from "./domain";
import type { ClientProfileInput, FreelanceProfileInput, ProjectInput, ProposalInput, RecruiterCandidateInput, RequirementInput } from "./schemas";

export type MilestoneInputT = { title: string; description: string; amount: number; due_date: string | null };

export function client() {
  const c = getSupabase();
  if (!c) throw new Error("Cloud is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  return c;
}

export type Res<T> = { data: T | null; error: { message: string } | null };
export function unwrap<T>(res: Res<T>): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
export const orEmpty = <T>(res: Res<T[]>): T[] => unwrap(res) ?? [];

export const BUCKET = "marketplace-private";
export const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 120);

// ---------- row types ----------

export interface FreelanceProfile extends FreelanceProfileInput {
  user_id: string;
  verification: "pending" | "verified" | "rejected";
  placements_count: number;
  photo_path: string | null;
}

export interface RecruiterCandidate extends RecruiterCandidateInput {
  id: string;
  recruiter_id: string;
  resume_path: string | null;
  consent_status: ConsentStatus;
  consent_requested_at: string | null;
  consent_expires_at: string | null;
  consent_responded_at: string | null;
  pool_status: "active" | "archived";
  updated_at: string;
}

export interface Requirement extends RequirementInput {
  id: string;
  company_id: string;
  status: "draft" | "published" | "paused" | "closed" | "filled";
  published_at: string | null;
  created_at: string;
  companies?: { name: string; location: string | null; verification: string } | null;
}

export interface SubmissionRow {
  id: string;
  requirement_id: string;
  recruiter_id: string;
  recruiter_candidate_id: string;
  stage: RecruiterStage;
  candidate_key: string;
  offer_ctc_lpa: number | null;
  recruiter_note: string;
  submitted_at: string;
  stage_changed_at: string;
  joined_at: string | null;
  hiring_requirements?: { title: string; company_id: string; companies?: { name: string } | null } | null;
  recruiter_candidates?: { full_name: string } | null;
}

export interface SubmissionEventRow {
  id: number;
  actor_id: string | null;
  kind: "created" | "stage" | "note";
  from_stage: RecruiterStage | null;
  to_stage: RecruiterStage | null;
  body: string | null;
  created_at: string;
}

export interface BonusRow {
  id: string;
  recruiter_submission_id: string;
  recruiter_id: string;
  company_id: string;
  requirement_id: string;
  bonus_type: "fixed" | "percentage";
  basis_ctc_lpa: number | null;
  amount_inr: number;
  status: BonusStatus;
  eligible_after: string | null;
  eligible_at: string | null;
  payout_reference: string | null;
  paid_at: string | null;
  created_at: string;
  requirement_title?: string | null;
}

export interface CompanySubmissionCandidate {
  recruiter_candidate_id: string;
  full_name: string;
  headline: string | null;
  summary: string | null;
  location: string | null;
  years_experience: number | null;
  skills: string[];
  role_category: string | null;
  specialization: string | null;
  expected_ctc_lpa: number | null;
  notice_period_days: number | null;
  availability: string;
}

export interface ClientProfile extends ClientProfileInput {
  user_id: string;
}

export interface ProjectRow extends ProjectInput {
  id: string;
  client_id: string;
  client_name: string;
  status: ProjectStatus;
  published_at: string | null;
  awarded_at: string | null;
  completed_at: string | null;
  updated_at: string;
  technologies: string[];
}

export interface ProjectAttachment {
  id: string;
  project_id: string;
  kind: "reference" | "attachment" | "workspace";
  file_name: string;
  storage_path: string;
  mime_type: string | null;
  size_bytes: number;
  is_confidential: boolean;
  created_at: string;
}

export interface ProposalRow {
  id: string;
  project_id: string;
  company_id: string;
  status: "draft" | "submitted" | "shortlisted" | "rejected" | "withdrawn" | "awarded" | "not_selected";
  revision: number;
  price: number | null;
  currency: string | null;
  timeline_weeks: number | null;
  proposed_start: string | null;
  understanding: string;
  solution: string;
  technical_approach: string;
  scope: string;
  deliverables: string;
  team_composition: { role: string; count: number }[];
  relevant_experience: string;
  portfolio_refs: string[];
  milestones: MilestoneInputT[];
  payment_schedule: string;
  assumptions: string;
  exclusions: string;
  valid_until: string | null;
  client_saved: boolean;
  submitted_at: string | null;
  updated_at: string;
}

export interface ComparisonRow {
  proposal_id: string;
  company_id: string;
  company_name: string;
  company_verification: string;
  status: ProposalRow["status"];
  price: number | null;
  currency: string | null;
  timeline_weeks: number | null;
  relevant_experience: string;
  client_saved: boolean;
  revision: number;
  submitted_at: string | null;
  avg_rating: number | null;
  completed_projects: number;
  review_count: number;
  total_count: number;
}

export interface ComparisonFilters {
  status?: string;
  min_price?: number;
  max_price?: number;
  max_timeline_weeks?: number;
  min_rating?: number;
  verified_only?: boolean;
  saved_only?: boolean;
  shortlisted_only?: boolean;
  experience?: string;
}

export interface MeetingRow {
  id: string;
  project_id: string;
  proposal_id: string;
  status: MeetingStatus;
  scheduled_at: string;
  proposed_by: "client" | "company";
  time_zone: string;
  meeting_link: string | null;
  agenda: string;
  created_at: string;
}

export interface AwardRow {
  id: string;
  project_id: string;
  proposal_id: string;
  company_id: string;
  status: "offered" | "accepted" | "declined" | "withdrawn";
  agreed_price: number;
  currency: string;
  agreed_timeline_weeks: number;
  offered_at: string;
  responded_at: string | null;
}

export interface MilestoneRow {
  id: string;
  project_id: string;
  award_id: string;
  position: number;
  title: string;
  description: string;
  amount: number;
  due_date: string | null;
  status: "pending" | "submitted" | "approved" | "rejected";
  submission_note: string;
  review_note: string;
}

export interface CompanyServiceProfile {
  company_id: string;
  years_in_business: number | null;
  team_size: number | null;
  services: string[];
  technologies: string[];
  certifications: string[];
  portfolio: { title: string; url: string | null; summary: string }[];
  case_studies: { title: string; summary: string }[];
  availability: "available" | "limited" | "unavailable";
  contact_name: string | null;
  contact_role: string | null;
  logo_path: string | null;
}

// ---------- module 1: freelance recruiters ----------

export async function getFreelanceProfile(userId: string): Promise<FreelanceProfile | null> {
  return unwrap(await client().from("freelance_profiles").select("*").eq("user_id", userId).maybeSingle()) as FreelanceProfile | null;
}

export async function saveFreelanceProfile(userId: string, input: FreelanceProfileInput) {
  const row = { ...input, user_id: userId };
  const existing = await getFreelanceProfile(userId);
  if (existing) {
    const patch: Partial<typeof row> = { ...row };
    delete patch.user_id;
    unwrap(await client().from("freelance_profiles").update(patch).eq("user_id", userId).select("user_id").single());
  } else {
    unwrap(await client().from("freelance_profiles").insert(row).select("user_id").single());
  }
}

export async function listRecruiterCandidates(recruiterId: string, query?: { skill?: string; availability?: string; q?: string }): Promise<RecruiterCandidate[]> {
  let q = client().from("recruiter_candidates").select("*").eq("recruiter_id", recruiterId).eq("pool_status", "active").order("updated_at", { ascending: false });
  if (query?.skill) q = q.contains("skills", [query.skill.toLowerCase()]);
  if (query?.availability) q = q.eq("availability", query.availability);
  if (query?.q) q = q.ilike("full_name", `%${query.q}%`);
  return orEmpty(await q) as RecruiterCandidate[];
}

export async function getRecruiterCandidate(id: string): Promise<RecruiterCandidate | null> {
  return unwrap(await client().from("recruiter_candidates").select("*").eq("id", id).maybeSingle()) as RecruiterCandidate | null;
}

export async function saveRecruiterCandidate(recruiterId: string, input: RecruiterCandidateInput, id?: string): Promise<string> {
  if (id) {
    unwrap(await client().from("recruiter_candidates").update(input).eq("id", id).select("id").single());
    return id;
  }
  const row = unwrap(await client().from("recruiter_candidates").insert({ ...input, recruiter_id: recruiterId }).select("id").single());
  return (row as unknown as { id: string }).id;
}

/** Uploads a resume into the private bucket under the candidate's folder, then records the path. */
export async function uploadCandidateResume(candidateId: string, file: File): Promise<string> {
  const path = `resumes/${candidateId}/${Date.now()}-${safeName(file.name)}`;
  const up = await client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new Error(up.error.message);
  unwrap(await client().from("recruiter_candidates").update({ resume_path: path }).eq("id", candidateId).select("id").single());
  return path;
}

export async function signedFileUrl(path: string, seconds = 300): Promise<string> {
  const res = await client().storage.from(BUCKET).createSignedUrl(path, seconds);
  if (res.error || !res.data) throw new Error(res.error?.message ?? "Could not open the file");
  return res.data.signedUrl;
}

export async function requestCandidateConsent(candidateId: string): Promise<string> {
  return unwrap(await client().rpc("request_candidate_consent", { p_candidate: candidateId }) as Res<string>);
}

export async function respondCandidateConsent(token: string, accept: boolean): Promise<string> {
  return unwrap(await client().rpc("respond_candidate_consent", { p_token: token, p_accept: accept }) as Res<string>);
}

export async function listPublishedRequirements(filters: { skill?: string; q?: string } = {}): Promise<Requirement[]> {
  let q = client()
    .from("hiring_requirements")
    .select("*, companies(name, location, verification)")
    .eq("status", "published")
    .order("published_at", { ascending: false });
  if (filters.skill) q = q.contains("required_skills", [filters.skill.toLowerCase()]);
  if (filters.q) q = q.ilike("title", `%${filters.q}%`);
  return orEmpty(await q) as unknown as Requirement[];
}

export async function listCompanyRequirements(companyId: string): Promise<Requirement[]> {
  return orEmpty(await client().from("hiring_requirements").select("*").eq("company_id", companyId).order("created_at", { ascending: false })) as Requirement[];
}

export async function getRequirement(id: string): Promise<Requirement | null> {
  return unwrap(await client().from("hiring_requirements").select("*, companies(name, location, verification)").eq("id", id).maybeSingle()) as unknown as Requirement | null;
}

export async function saveRequirement(companyId: string, userId: string, input: RequirementInput, id?: string): Promise<string> {
  if (id) {
    unwrap(await client().from("hiring_requirements").update(input).eq("id", id).select("id").single());
    return id;
  }
  const row = unwrap(await client().from("hiring_requirements").insert({ ...input, company_id: companyId, created_by: userId }).select("id").single());
  return (row as unknown as { id: string }).id;
}

export async function setRequirementStatus(id: string, status: "published" | "paused" | "closed" | "filled") {
  unwrap(await client().rpc("set_requirement_status", { p_requirement: id, p_status: status }) as Res<unknown>);
}

export async function submitCandidate(requirementId: string, candidateId: string, note: string): Promise<string> {
  return unwrap(await client().rpc("submit_candidate", { p_requirement: requirementId, p_candidate: candidateId, p_note: note, p_accept_terms: true }) as Res<string>);
}

export async function listMySubmissions(recruiterId: string): Promise<SubmissionRow[]> {
  return orEmpty(
    await client()
      .from("recruiter_submissions")
      .select("*, hiring_requirements(title, company_id, companies(name)), recruiter_candidates(full_name)")
      .eq("recruiter_id", recruiterId)
      .order("submitted_at", { ascending: false }),
  ) as unknown as SubmissionRow[];
}

export async function getMySubmission(id: string): Promise<SubmissionRow | null> {
  return unwrap(
    await client()
      .from("recruiter_submissions")
      .select("*, hiring_requirements(title, company_id, companies(name)), recruiter_candidates(full_name)")
      .eq("id", id)
      .maybeSingle(),
  ) as unknown as SubmissionRow | null;
}

export async function listRequirementSubmissions(requirementId: string): Promise<SubmissionRow[]> {
  return orEmpty(
    await client()
      .from("recruiter_submissions")
      .select("*, hiring_requirements(title, company_id, companies(name))")
      .eq("requirement_id", requirementId)
      .order("submitted_at", { ascending: false }),
  ) as unknown as SubmissionRow[];
}

/** Company view of a consented candidate. Contact details and resume paths are never selected. */
export async function getCompanyCandidate(recruiterCandidateId: string): Promise<CompanySubmissionCandidate | null> {
  return unwrap(
    await client().from("company_submission_candidates").select("*").eq("recruiter_candidate_id", recruiterCandidateId).maybeSingle(),
  ) as CompanySubmissionCandidate | null;
}

export async function moveSubmission(id: string, toStage: RecruiterStage, note: string, offerCtcLpa?: number | null) {
  unwrap(await client().rpc("move_recruiter_submission", { p_submission: id, p_to_stage: toStage, p_note: note, p_offer_ctc_lpa: offerCtcLpa ?? null }) as Res<unknown>);
}

export async function listSubmissionEvents(id: string): Promise<SubmissionEventRow[]> {
  return orEmpty(await client().from("recruiter_submission_events").select("id, actor_id, kind, from_stage, to_stage, body, created_at").eq("recruiter_submission_id", id).order("id")) as SubmissionEventRow[];
}

export async function listMyBonuses(): Promise<BonusRow[]> {
  const rows = orEmpty(await client().from("recruiter_bonus_records").select("*").order("created_at", { ascending: false })) as BonusRow[];
  return rows;
}

export async function listBonusEvents(bonusId: string) {
  return orEmpty(await client().from("recruiter_bonus_events").select("id, actor_id, from_status, to_status, note, created_at").eq("bonus_id", bonusId).order("id"));
}

export async function refreshDueBonuses(): Promise<number> {
  return unwrap(await client().rpc("refresh_due_bonuses") as Res<number>);
}

export async function confirmBonus(id: string, action: "approve" | "pay", reference: string | null) {
  unwrap(await client().rpc("confirm_bonus", { p_bonus: id, p_action: action, p_reference: reference }) as Res<unknown>);
}

export async function raiseBonusDispute(id: string, reason: string) {
  unwrap(await client().rpc("raise_bonus_dispute", { p_bonus: id, p_reason: reason }) as Res<unknown>);
}

export async function rateRecruiter(submissionId: string, rating: number, comment: string) {
  unwrap(await client().rpc("rate_recruiter", { p_submission: submissionId, p_rating: rating, p_comment: comment }) as Res<unknown>);
}

export async function getRecruiterRating(recruiterId: string): Promise<{ avg_rating: number | null; review_count: number }> {
  const row = unwrap(await client().from("recruiter_rating_summary").select("avg_rating, review_count").eq("recruiter_id", recruiterId).maybeSingle());
  return (row as { avg_rating: number | null; review_count: number } | null) ?? { avg_rating: null, review_count: 0 };
}

// ---------- module 2: client projects and bidding ----------

export async function getClientProfile(userId: string): Promise<ClientProfile | null> {
  return unwrap(await client().from("client_profiles").select("*").eq("user_id", userId).maybeSingle()) as ClientProfile | null;
}

export async function saveClientProfile(userId: string, input: ClientProfileInput) {
  const existing = await getClientProfile(userId);
  if (existing) {
    unwrap(await client().from("client_profiles").update(input).eq("user_id", userId).select("user_id").single());
  } else {
    unwrap(await client().from("client_profiles").insert({ ...input, user_id: userId }).select("user_id").single());
  }
}

export async function listMyProjects(clientId: string): Promise<ProjectRow[]> {
  return orEmpty(await client().from("projects").select("*").eq("client_id", clientId).order("updated_at", { ascending: false })) as unknown as ProjectRow[];
}

export async function getProject(id: string): Promise<ProjectRow | null> {
  return unwrap(await client().from("projects").select("*").eq("id", id).maybeSingle()) as unknown as ProjectRow | null;
}

export interface MarketplaceProjectFilters {
  q?: string;
  category?: string;
  min_budget?: number;
  max_budget?: number;
  max_duration_weeks?: number;
  skill?: string;
  location?: string;
}

/** Published projects visible to the caller, paged on the server (20 per page). */
export async function listMarketplaceProjects(filters: MarketplaceProjectFilters, page: number): Promise<{ rows: ProjectRow[]; total: number }> {
  const from = (page - 1) * 20;
  let q = client()
    .from("projects")
    .select("*", { count: "exact" })
    .eq("status", "published")
    .eq("visibility", "public")
    .order("published_at", { ascending: false })
    .range(from, from + 19);
  if (filters.q) q = q.ilike("title", `%${filters.q}%`);
  if (filters.category) q = q.eq("category", filters.category);
  if (filters.min_budget != null) q = q.gte("budget_max", filters.min_budget);
  if (filters.max_budget != null) q = q.lte("budget_min", filters.max_budget);
  if (filters.max_duration_weeks != null) q = q.lte("duration_weeks", filters.max_duration_weeks);
  if (filters.skill) q = q.contains("technologies", [filters.skill.toLowerCase()]);
  if (filters.location) q = q.ilike("location", `%${filters.location}%`);
  const res = (await q) as unknown as { data: ProjectRow[] | null; error: { message: string } | null; count: number | null };
  if (res.error) throw new Error(res.error.message);
  return { rows: res.data ?? [], total: res.count ?? 0 };
}

export async function getInterestCount(projectId: string): Promise<number> {
  const row = unwrap(await client().from("project_interest_counts").select("interested_companies").eq("project_id", projectId).maybeSingle());
  return (row as { interested_companies: number } | null)?.interested_companies ?? 0;
}

export async function saveProject(id: string | null, input: ProjectInput): Promise<string> {
  const payload = { ...input, technologies: input.technologies, budget_min: input.budget_min, budget_max: input.budget_max };
  return unwrap(await client().rpc("save_project", { p_project: id, p: payload }) as Res<string>);
}

export async function projectTransition(id: string, action: "publish" | "pause" | "resume" | "close" | "cancel", note = "") {
  unwrap(await client().rpc("project_transition", { p_project: id, p_action: action, p_note: note }) as Res<unknown>);
}

export async function listProjectAttachments(projectId: string): Promise<ProjectAttachment[]> {
  return orEmpty(await client().from("project_attachments").select("*").eq("project_id", projectId).order("created_at")) as ProjectAttachment[];
}

export async function uploadProjectFile(projectId: string, kind: "reference" | "attachment" | "workspace", file: File, confidential: boolean) {
  const path = `projects/${projectId}/${Date.now()}-${safeName(file.name)}`;
  const up = await client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new Error(up.error.message);
  unwrap(await client().rpc("register_project_attachment", {
    p_project: projectId, p_kind: kind, p_path: path, p_name: file.name, p_mime: file.type || null,
    p_size: file.size, p_confidential: confidential,
  }) as Res<unknown>);
}

export async function expressInterest(projectId: string) {
  unwrap(await client().rpc("express_interest", { p_project: projectId }) as Res<unknown>);
}

export async function listSavedProjectIds(userId: string): Promise<string[]> {
  const rows = orEmpty(await client().from("project_saves").select("project_id").eq("user_id", userId));
  return (rows as { project_id: string }[]).map((r) => r.project_id);
}

export async function setProjectSaved(userId: string, projectId: string, saved: boolean) {
  if (saved) {
    unwrap(await client().from("project_saves").insert({ user_id: userId, project_id: projectId }).select("project_id").single());
  } else {
    unwrap(await client().from("project_saves").delete().eq("user_id", userId).eq("project_id", projectId).select("project_id"));
  }
}

export async function saveProposal(projectId: string, input: ProposalInput, submit: boolean): Promise<string> {
  return unwrap(await client().rpc("save_proposal", { p_project: projectId, p: input, p_submit: submit }) as Res<string>);
}

export async function getMyProposal(projectId: string, companyId: string): Promise<ProposalRow | null> {
  return unwrap(await client().from("proposals").select("*").eq("project_id", projectId).eq("company_id", companyId).maybeSingle()) as unknown as ProposalRow | null;
}

export async function getProposal(id: string): Promise<ProposalRow | null> {
  return unwrap(await client().from("proposals").select("*").eq("id", id).maybeSingle()) as unknown as ProposalRow | null;
}

export async function withdrawProposal(id: string, reason: string) {
  unwrap(await client().rpc("withdraw_proposal", { p_proposal: id, p_reason: reason }) as Res<unknown>);
}

export async function listProposalRevisions(proposalId: string) {
  return orEmpty(await client().from("proposal_revisions").select("revision, created_at, snapshot").eq("proposal_id", proposalId).order("revision")) as { revision: number; created_at: string; snapshot: Record<string, unknown> }[];
}

export async function listProjectProposals(projectId: string, filters: ComparisonFilters, sort: string, page: number, pageSize = 20): Promise<ComparisonRow[]> {
  return orEmpty(await client().rpc("list_project_proposals", {
    p_project: projectId, p_filters: filters, p_sort: sort, p_page: page, p_page_size: pageSize,
  }) as unknown as Res<ComparisonRow[]>);
}

export async function clientReviewProposal(id: string, action: "shortlist" | "unshortlist" | "reject" | "save" | "unsave" | "clarify" | "request_revision", note = "") {
  unwrap(await client().rpc("client_review_proposal", { p_proposal: id, p_action: action, p_note: note }) as Res<unknown>);
}

export async function listProposalMessages(proposalId: string) {
  return orEmpty(await client().from("project_messages").select("id, author_id, kind, body, created_at").eq("proposal_id", proposalId).order("id")) as {
    id: number; author_id: string | null; kind: "message" | "clarification" | "revision_request" | "system"; body: string; created_at: string;
  }[];
}

export async function postProposalMessage(proposalId: string, body: string) {
  unwrap(await client().rpc("post_project_message", { p_proposal: proposalId, p_body: body }) as Res<unknown>);
}

export async function proposeMeeting(proposalId: string, input: { scheduled_at: string; time_zone: string; agenda: string; meeting_link: string | null }): Promise<string> {
  return unwrap(await client().rpc("propose_meeting", {
    p_proposal: proposalId, p_scheduled_at: input.scheduled_at, p_time_zone: input.time_zone,
    p_agenda: input.agenda, p_meeting_link: input.meeting_link,
  }) as Res<string>);
}

export async function listProjectMeetings(projectId: string): Promise<MeetingRow[]> {
  return orEmpty(await client().from("meetings").select("*").eq("project_id", projectId).order("scheduled_at")) as MeetingRow[];
}

export async function respondMeeting(id: string, action: "accept" | "propose" | "decline" | "cancel" | "complete", extra: { scheduled_at?: string; time_zone?: string; meeting_link?: string | null } = {}) {
  unwrap(await client().rpc("respond_meeting", {
    p_meeting: id, p_action: action, p_scheduled_at: extra.scheduled_at ?? null,
    p_time_zone: extra.time_zone ?? null, p_meeting_link: extra.meeting_link ?? null,
  }) as Res<unknown>);
}

export async function awardProject(projectId: string, proposalId: string, note = ""): Promise<string> {
  return unwrap(await client().rpc("award_project", { p_project: projectId, p_proposal: proposalId, p_note: note }) as Res<string>);
}

export async function listProjectAwards(projectId: string): Promise<AwardRow[]> {
  return orEmpty(await client().from("project_awards").select("*").eq("project_id", projectId).order("offered_at", { ascending: false })) as AwardRow[];
}

export async function respondAward(awardId: string, accept: boolean, note = "") {
  unwrap(await client().rpc("respond_award", { p_award: awardId, p_accept: accept, p_note: note }) as Res<unknown>);
}

export async function withdrawAward(awardId: string) {
  unwrap(await client().rpc("withdraw_award", { p_award: awardId }) as Res<unknown>);
}

export async function startProjectWork(projectId: string) {
  unwrap(await client().rpc("start_project_work", { p_project: projectId }) as Res<unknown>);
}

export async function addProjectUpdate(projectId: string, body: string) {
  unwrap(await client().rpc("add_project_update", { p_project: projectId, p_body: body }) as Res<unknown>);
}

export async function listProjectUpdates(projectId: string) {
  return orEmpty(await client().from("project_updates").select("id, author_id, body, created_at").eq("project_id", projectId).order("created_at", { ascending: false })) as { id: string; author_id: string | null; body: string; created_at: string }[];
}

export async function listProjectMilestones(projectId: string): Promise<MilestoneRow[]> {
  return orEmpty(await client().from("project_milestones").select("*").eq("project_id", projectId).order("position")) as MilestoneRow[];
}

export async function submitMilestone(id: string, note: string) {
  unwrap(await client().rpc("submit_milestone", { p_milestone: id, p_note: note }) as Res<unknown>);
}

export async function reviewMilestone(id: string, approve: boolean, note = "") {
  unwrap(await client().rpc("review_milestone", { p_milestone: id, p_approve: approve, p_note: note }) as Res<unknown>);
}

export async function requestProjectChange(projectId: string, body: string) {
  unwrap(await client().rpc("request_project_change", { p_project: projectId, p_body: body }) as Res<unknown>);
}

export async function listProjectChanges(projectId: string) {
  return orEmpty(await client().from("project_change_requests").select("*").eq("project_id", projectId).order("created_at", { ascending: false })) as {
    id: string; requested_by: string | null; body: string; status: "open" | "accepted" | "rejected"; decision_note: string; created_at: string;
  }[];
}

export async function decideChangeRequest(id: string, accept: boolean, note = "") {
  unwrap(await client().rpc("decide_change_request", { p_change: id, p_accept: accept, p_note: note }) as Res<unknown>);
}

export async function completeProject(projectId: string) {
  unwrap(await client().rpc("complete_project", { p_project: projectId }) as Res<unknown>);
}

export async function raiseProjectDispute(projectId: string, reason: string) {
  unwrap(await client().rpc("raise_project_dispute", { p_project: projectId, p_reason: reason }) as Res<string>);
}

export async function submitProjectReview(projectId: string, scores: Record<string, number>, overall: number, comment: string) {
  unwrap(await client().rpc("submit_project_review", { p_project: projectId, p_scores: scores, p_overall: overall, p_comment: comment }) as Res<string>);
}

export async function listProjectReviews(projectId: string) {
  return orEmpty(await client().from("project_reviews").select("id, reviewer_side, scores, overall, comment, moderation, created_at, reviewer_id").eq("project_id", projectId).order("created_at")) as {
    id: string; reviewer_side: "client" | "company"; scores: Record<string, number>; overall: number; comment: string; moderation: string; created_at: string; reviewer_id: string;
  }[];
}

export async function getCompanyServiceProfile(companyId: string): Promise<CompanyServiceProfile | null> {
  return unwrap(await client().from("company_service_profiles").select("*").eq("company_id", companyId).maybeSingle()) as CompanyServiceProfile | null;
}

export async function saveCompanyServiceProfile(companyId: string, patch: Partial<Omit<CompanyServiceProfile, "company_id">>) {
  const existing = await getCompanyServiceProfile(companyId);
  if (existing) {
    unwrap(await client().from("company_service_profiles").update(patch).eq("company_id", companyId).select("company_id").single());
  } else {
    unwrap(await client().from("company_service_profiles").insert({ ...patch, company_id: companyId }).select("company_id").single());
  }
}

export async function getCompanyProjectStats(companyId: string): Promise<{ completed_projects: number; avg_rating: number | null; review_count: number }> {
  const row = unwrap(await client().from("company_project_stats").select("completed_projects, avg_rating, review_count").eq("company_id", companyId).maybeSingle());
  return (row as { completed_projects: number; avg_rating: number | null; review_count: number } | null) ?? { completed_projects: 0, avg_rating: null, review_count: 0 };
}

// ---------- module 3: admin ----------

export async function adminMarketplaceMetrics(): Promise<Record<string, number>> {
  return unwrap(await client().rpc("admin_marketplace_metrics") as Res<Record<string, number>>);
}

export async function adminListRecruiters(verification?: string) {
  let q = client().from("freelance_profiles").select("user_id, headline, verification, placements_count, created_at").order("created_at", { ascending: false });
  if (verification) q = q.eq("verification", verification);
  return orEmpty(await q) as { user_id: string; headline: string | null; verification: string; placements_count: number; created_at: string }[];
}

export async function adminSetRecruiterVerification(userId: string, status: "verified" | "rejected" | "pending") {
  unwrap(await client().rpc("admin_set_recruiter_verification", { p_user: userId, p_status: status }) as Res<unknown>);
}

export async function adminListDisputes(status: "open" | "resolved" = "open") {
  return orEmpty(await client().from("disputes").select("*").eq("status", status).order("created_at", { ascending: false })) as {
    id: string; subject_type: "bonus" | "project"; subject_id: string; reason: string; prior_status: string; status: string; created_at: string;
  }[];
}

export async function adminResolveDispute(id: string, outcome: "restore" | "void" | "cancel", resolution: string) {
  unwrap(await client().rpc("admin_resolve_dispute", { p_dispute: id, p_outcome: outcome, p_resolution: resolution }) as Res<unknown>);
}

export async function adminListReviews(moderation: "published" | "hidden") {
  return orEmpty(await client().from("project_reviews").select("id, project_id, reviewer_side, overall, comment, moderation, created_at").eq("moderation", moderation).order("created_at", { ascending: false }).limit(100));
}

export async function adminModerateReview(id: string, visibility: "published" | "hidden") {
  unwrap(await client().rpc("admin_moderate_review", { p_review: id, p_visibility: visibility }) as Res<unknown>);
}

export async function adminListAudit(limit = 100) {
  return orEmpty(await client().from("audit_events").select("id, actor_id, action, entity, entity_id, created_at").order("id", { ascending: false }).limit(limit));
}

// ---------- shared uploads ----------

/** Profile photo for a freelance recruiter, stored under avatars/<user id>/. */
export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const path = `avatars/${userId}/${Date.now()}-${safeName(file.name)}`;
  const up = await client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new Error(up.error.message);
  unwrap(await client().from("freelance_profiles").update({ photo_path: path }).eq("user_id", userId).select("user_id").single());
  return path;
}

/** Company logo, stored under logos/<company id>/. */
export async function uploadCompanyLogo(companyId: string, file: File): Promise<string> {
  const path = `logos/${companyId}/${Date.now()}-${safeName(file.name)}`;
  const up = await client().storage.from(BUCKET).upload(path, file, { contentType: file.type, upsert: false });
  if (up.error) throw new Error(up.error.message);
  await saveCompanyServiceProfile(companyId, { logo_path: path });
  return path;
}

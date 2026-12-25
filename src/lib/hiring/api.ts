// Typed data access for the hiring portal. Pages call these functions only, never the Supabase client directly.
// Every function throws Error(message) on failure so callers can show `error.message` as-is (the RPCs raise readable messages).
// Embeds are avoided where the FK target is not guaranteed; related rows are merged by id instead.
import { getSupabase } from "@/lib/supabase/client";
import type { RegisterInput } from "./schemas";
import type {
  CandidateProfile,
  Company,
  CompanyMember,
  Incentive,
  IncentiveStatus,
  Interview,
  InterviewStatus,
  InterviewMode,
  JobOpening,
  MyInterview,
  OnboardingCase,
  OnboardingField,
  OnboardingItem,
  OnboardingKind,
  OnboardingTemplate,
  OnboardingTemplateItem,
  Notification,
  Profile,
  Recommendation,
  Stage,
  Submission,
  SubmissionEvent,
  Verification,
  OpeningStatus,
  EmploymentType,
  WorkMode,
} from "./types";

// ---------- plumbing ----------

function client() {
  const c = getSupabase();
  if (!c) throw new Error("Cloud is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  return c;
}

type Res<T> = { data: T | null; error: { message: string } | null };
function unwrap<T>(res: Res<T>): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}
const orEmpty = <T>(res: Res<T[]>): T[] => unwrap(res) ?? [];

// ---------- joined shapes ----------

export type OpeningWithCompany = JobOpening & { company: { name: string; location: string | null; verification: Verification } | null };

export interface PipelineRow extends Submission {
  candidate_name: string | null;
  candidate: Pick<CandidateProfile, "headline" | "skills" | "years_experience" | "location" | "discoverable" | "resume_url" | "linkedin_url" | "contact_email"> | null;
}

export interface ApplicationRow extends Submission {
  opening: { id: string; title: string; location: string | null; status: OpeningStatus; company: { name: string } | null } | null;
}

export interface IncentiveRow extends Incentive {
  candidate_name: string | null;
  opening_title: string | null;
  submission_stage: Stage | null;
}

export interface CaseRow extends OnboardingCase {
  candidate_name: string | null;
  opening_title: string | null;
  company_name: string | null;
}

export interface TemplateWithItems extends OnboardingTemplate {
  items: OnboardingTemplateItem[];
}

export interface TemplateItemPayload {
  kind: OnboardingKind;
  title: string;
  description: string;
  required: boolean;
  due_days: number | null;
  fields: OnboardingField[];
}

export interface OpeningPayload {
  company_id: string;
  title: string;
  description: string;
  location: string | null;
  employment_type: EmploymentType;
  work_mode: WorkMode;
  min_years: number | null;
  max_years: number | null;
  salary_min_lpa: number | null;
  salary_max_lpa: number | null;
  skills: string[];
  referral_bonus_inr: number;
  openings_count: number;
  status: OpeningStatus;
}

// ---------- auth ----------

export async function getAuthUser() {
  const { data } = await client().auth.getUser();
  return data.user ?? null;
}

export async function signIn(email: string, password: string) {
  unwrap({ data: null, error: (await client().auth.signInWithPassword({ email, password })).error });
}

export async function signUp(input: RegisterInput) {
  const { data, error } = await client().auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/portal` : undefined,
      data: {
        role: input.role,
        full_name: input.full_name.trim(),
        company_name: input.role === "hr" || (input.role === "client" && input.client_type === "business") ? input.company_name.trim() : "",
        invite_code: input.role === "hr" ? input.invite_code.trim().toLowerCase() : "",
        client_type: input.role === "client" ? input.client_type : "individual",
      },
    },
  });
  if (error) throw new Error(error.message);
  return { needsConfirmation: !data.session };
}

export async function signOut() {
  unwrap({ data: null, error: (await client().auth.signOut()).error });
}

// ---------- profile & membership ----------

export async function getProfile(userId: string): Promise<Profile | null> {
  return unwrap(await client().from("profiles").select("*").eq("id", userId).maybeSingle()) as Profile | null;
}

export async function updateMyName(userId: string, fullName: string) {
  unwrap(await client().from("profiles").update({ full_name: fullName.trim() }).eq("id", userId));
}

export async function getMembership(userId: string): Promise<CompanyMember | null> {
  return unwrap(await client().from("company_members").select("*").eq("user_id", userId).maybeSingle()) as CompanyMember | null;
}

/** Display names for a set of profile ids. RLS decides which names the caller may see; missing ones are omitted. */
export async function profileNames(ids: string[]): Promise<Map<string, string | null>> {
  const unique = [...new Set(ids.filter(Boolean))];
  const map = new Map<string, string | null>();
  if (unique.length === 0) return map;
  const rows = orEmpty(await client().from("profiles").select("id, full_name").in("id", unique) as Res<{ id: string; full_name: string | null }[]>);
  rows.forEach((r) => map.set(r.id, r.full_name));
  return map;
}

// ---------- candidate ----------

export async function getCandidateProfile(userId: string): Promise<CandidateProfile | null> {
  return unwrap(await client().from("candidate_profiles").select("*").eq("user_id", userId).maybeSingle()) as CandidateProfile | null;
}

export async function saveCandidateProfile(userId: string, patch: Omit<CandidateProfile, "user_id" | "updated_at">) {
  unwrap(await client().from("candidate_profiles").upsert({ user_id: userId, ...patch, updated_at: new Date().toISOString() }));
}

/** Open roles visible to candidates (RLS: status open and company verified). */
export async function listOpenOpenings(): Promise<OpeningWithCompany[]> {
  return orEmpty(
    (await client()
      .from("job_openings")
      .select("*, company:companies(name, location, verification)")
      .eq("status", "open")
      .order("created_at", { ascending: false })) as Res<OpeningWithCompany[]>,
  );
}

export async function applyToOpening(openingId: string, note: string): Promise<string> {
  return unwrap(await client().rpc("apply_to_opening", { p_opening: openingId, p_note: note.trim() })) as string;
}

export async function listMyApplications(userId: string): Promise<ApplicationRow[]> {
  return orEmpty(
    (await client()
      .from("submissions")
      .select("*, opening:job_openings(id, title, location, status, company:companies(name))")
      .eq("candidate_id", userId)
      .order("created_at", { ascending: false })) as Res<ApplicationRow[]>,
  );
}

export async function listSubmissionEvents(submissionId: string): Promise<SubmissionEvent[]> {
  return orEmpty(
    (await client().from("submission_events").select("*").eq("submission_id", submissionId).order("id", { ascending: true })) as Res<SubmissionEvent[]>,
  );
}

export async function moveSubmission(submissionId: string, toStage: Stage, note = "") {
  unwrap(await client().rpc("move_submission", { p_submission: submissionId, p_to_stage: toStage, p_note: note.trim() }));
}

export async function listMyInterviews(): Promise<MyInterview[]> {
  return orEmpty((await client().from("my_interviews").select("*").order("scheduled_at", { ascending: true })) as Res<MyInterview[]>);
}

export async function listMyOnboardingCases(userId: string): Promise<CaseRow[]> {
  const rows = orEmpty(
    (await client()
      .from("onboarding_cases")
      .select("*, submission:submissions(opening:job_openings(title, company:companies(name)))")
      .eq("candidate_id", userId)
      .order("created_at", { ascending: false })) as Res<
      (OnboardingCase & { submission: { opening: { title: string; company: { name: string } | null } | null } | null })[]
    >,
  );
  return rows.map(({ submission, ...c }) => ({
    ...c,
    candidate_name: null,
    opening_title: submission?.opening?.title ?? null,
    company_name: submission?.opening?.company?.name ?? null,
  }));
}

export async function listCaseItems(caseId: string): Promise<OnboardingItem[]> {
  return orEmpty(
    (await client().from("onboarding_items").select("*").eq("case_id", caseId).order("position", { ascending: true })) as Res<OnboardingItem[]>,
  );
}

export async function submitOnboardingItem(itemId: string, response: Record<string, unknown>) {
  unwrap(await client().rpc("submit_onboarding_item", { p_item: itemId, p_response: response }));
}

export async function listNotifications(userId: string, limit = 50): Promise<Notification[]> {
  return orEmpty(
    (await client()
      .from("notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(limit)) as Res<Notification[]>,
  );
}

export async function markNotificationRead(id: string) {
  unwrap(await client().from("notifications").update({ read_at: new Date().toISOString() }).eq("id", id));
}

export async function markAllNotificationsRead(userId: string) {
  unwrap(
    await client().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null),
  );
}

// ---------- company (HR) ----------

export async function getCompany(companyId: string): Promise<Company | null> {
  return unwrap(await client().from("companies").select("*").eq("id", companyId).maybeSingle()) as Company | null;
}

export async function updateCompany(companyId: string, patch: Partial<Pick<Company, "name" | "website" | "industry" | "location" | "about">>) {
  unwrap(await client().from("companies").update(patch).eq("id", companyId));
}

export async function getCompanyInviteCode(companyId: string): Promise<string | null> {
  const row = unwrap(await client().from("company_invites").select("code").eq("company_id", companyId).maybeSingle()) as { code: string } | null;
  return row?.code ?? null;
}

export async function listCompanyMembers(companyId: string): Promise<(CompanyMember & { full_name: string | null })[]> {
  const members = orEmpty(
    (await client().from("company_members").select("*").eq("company_id", companyId).order("created_at", { ascending: true })) as Res<CompanyMember[]>,
  );
  const names = await profileNames(members.map((m) => m.user_id));
  return members.map((m) => ({ ...m, full_name: names.get(m.user_id) ?? null }));
}

/** Talent pool: candidates who opted in (discoverable = true). RLS enforces the consent rule. */
export async function listCandidatePool(skill?: string): Promise<(CandidateProfile & { full_name: string | null })[]> {
  let q = client().from("candidate_profiles").select("*").eq("discoverable", true).order("updated_at", { ascending: false });
  if (skill?.trim()) q = q.contains("skills", [skill.trim().toLowerCase()]);
  const rows = orEmpty((await q) as Res<CandidateProfile[]>);
  const names = await profileNames(rows.map((r) => r.user_id));
  return rows.map((r) => ({ ...r, full_name: names.get(r.user_id) ?? null }));
}

export async function listCompanyOpenings(companyId: string): Promise<JobOpening[]> {
  return orEmpty(
    (await client().from("job_openings").select("*").eq("company_id", companyId).order("created_at", { ascending: false })) as Res<JobOpening[]>,
  );
}

export async function getOpening(openingId: string): Promise<OpeningWithCompany | null> {
  return unwrap(
    (await client().from("job_openings").select("*, company:companies(name, location, verification)").eq("id", openingId).maybeSingle()) as Res<OpeningWithCompany>,
  ) ?? null;
}

export async function saveOpening(id: string | null, payload: OpeningPayload): Promise<string> {
  if (id) {
    unwrap(await client().from("job_openings").update(payload).eq("id", id));
    return id;
  }
  const { data: u } = await client().auth.getUser();
  if (!u.user) throw new Error("Sign in first");
  const row = unwrap(
    (await client().from("job_openings").insert({ ...payload, created_by: u.user.id }).select("id").single()) as Res<{ id: string }>,
  );
  return row.id;
}

export async function setOpeningStatus(id: string, status: OpeningStatus) {
  unwrap(await client().from("job_openings").update({ status }).eq("id", id));
}

export async function deleteDraftOpening(id: string) {
  unwrap(await client().from("job_openings").delete().eq("id", id).eq("status", "draft"));
}

function stripUserId<T extends { user_id: string }>(row: T): Omit<T, "user_id"> {
  const copy: Partial<T> = { ...row };
  delete copy.user_id;
  return copy as Omit<T, "user_id">;
}

export async function listPipeline(openingId: string): Promise<PipelineRow[]> {
  const subs = orEmpty(
    (await client()
      .from("submissions")
      .select("*")
      .eq("opening_id", openingId)
      .order("created_at", { ascending: false })) as Res<Submission[]>,
  );
  if (subs.length === 0) return [];
  const ids = subs.map((s) => s.candidate_id);
  const [names, cands] = await Promise.all([
    profileNames(ids),
    client()
      .from("candidate_profiles")
      .select("user_id, headline, skills, years_experience, location, discoverable, resume_url, linkedin_url, contact_email")
      .in("user_id", [...new Set(ids)]),
  ]);
  const byUser = new Map(orEmpty(cands as Res<(NonNullable<PipelineRow["candidate"]> & { user_id: string })[]>).map((c) => [c.user_id, c]));
  return subs.map((s) => {
    const c = byUser.get(s.candidate_id);
    return { ...s, candidate_name: names.get(s.candidate_id) ?? null, candidate: c ? stripUserId(c) : null };
  });
}

export async function nominateCandidate(openingId: string, candidateId: string, note: string): Promise<string> {
  return unwrap(
    await client().rpc("nominate_candidate", { p_opening: openingId, p_candidate: candidateId, p_note: note.trim() }),
  ) as string;
}

export async function addSubmissionNote(submissionId: string, actorId: string, body: string) {
  unwrap(
    await client().from("submission_events").insert({ submission_id: submissionId, actor_id: actorId, kind: "note", body: body.trim() }),
  );
}

export async function listInterviewsFor(submissionIds: string[]): Promise<Interview[]> {
  if (submissionIds.length === 0) return [];
  return orEmpty(
    (await client().from("interviews").select("*").in("submission_id", submissionIds).order("scheduled_at", { ascending: true })) as Res<Interview[]>,
  );
}

export async function scheduleInterview(input: {
  submission_id: string;
  created_by: string;
  scheduled_at: string;
  mode: InterviewMode;
  interviewer: string | null;
  meeting_url: string | null;
}) {
  unwrap(await client().from("interviews").insert(input));
}

export async function updateInterview(
  id: string,
  patch: { status: InterviewStatus; rating: number | null; recommendation: Recommendation | null; feedback: string },
) {
  unwrap(await client().from("interviews").update(patch).eq("id", id));
}

export async function deleteInterview(id: string) {
  unwrap(await client().from("interviews").delete().eq("id", id));
}

export async function listIncentives(): Promise<IncentiveRow[]> {
  const rows = orEmpty(
    (await client()
      .from("incentives")
      .select("*, submission:submissions(id, stage, candidate_id, opening:job_openings(title))")
      .order("created_at", { ascending: false })) as Res<
      (Incentive & { submission: { id: string; stage: Stage; candidate_id: string; opening: { title: string } | null } | null })[]
    >,
  );
  const names = await profileNames(rows.map((r) => r.submission?.candidate_id ?? "").filter(Boolean));
  return rows.map(({ submission, ...i }) => ({
    ...i,
    candidate_name: submission ? names.get(submission.candidate_id) ?? null : null,
    opening_title: submission?.opening?.title ?? null,
    submission_stage: submission?.stage ?? null,
  }));
}

export async function setIncentiveStatus(id: string, status: Exclude<IncentiveStatus, "pending">, reference: string | null) {
  unwrap(await client().rpc("set_incentive_status", { p_incentive: id, p_status: status, p_reference: reference?.trim() || null }));
}

export async function listTemplates(companyId: string): Promise<TemplateWithItems[]> {
  const rows = orEmpty(
    (await client()
      .from("onboarding_templates")
      .select("*, items:onboarding_template_items(*)")
      .eq("company_id", companyId)
      .order("created_at", { ascending: true })) as Res<(OnboardingTemplate & { items: OnboardingTemplateItem[] })[]>,
  );
  return rows.map((t) => ({ ...t, items: [...t.items].sort((a, b) => a.position - b.position) }));
}

/** Creates (id null) or replaces a template and all its items in one transaction. Item order = array order. */
export async function saveTemplate(id: string | null, name: string, isDefault: boolean, items: TemplateItemPayload[]): Promise<string> {
  return unwrap(
    await client().rpc("save_onboarding_template", { p_template: id, p_name: name.trim(), p_is_default: isDefault, p_items: items }),
  ) as string;
}

export async function deleteTemplate(id: string) {
  unwrap(await client().from("onboarding_templates").delete().eq("id", id));
}

export async function listCompanyCases(companyId: string): Promise<CaseRow[]> {
  const cases = orEmpty(
    (await client()
      .from("onboarding_cases")
      .select("*, submission:submissions(opening:job_openings(title))")
      .eq("company_id", companyId)
      .order("created_at", { ascending: false })) as Res<
      (OnboardingCase & { submission: { opening: { title: string } | null } | null })[]
    >,
  );
  const names = await profileNames(cases.map((c) => c.candidate_id));
  return cases.map(({ submission, ...c }) => ({
    ...c,
    candidate_name: names.get(c.candidate_id) ?? null,
    opening_title: submission?.opening?.title ?? null,
    company_name: null,
  }));
}

export async function reviewOnboardingItem(itemId: string, approve: boolean, note: string) {
  unwrap(await client().rpc("review_onboarding_item", { p_item: itemId, p_approve: approve, p_note: note.trim() }));
}

// ---------- admin ----------

export async function adminListCompanies(): Promise<(Company & { member_count: number })[]> {
  const companies = orEmpty((await client().from("companies").select("*").order("created_at", { ascending: false })) as Res<Company[]>);
  const members = orEmpty((await client().from("company_members").select("company_id")) as Res<{ company_id: string }[]>);
  const counts = new Map<string, number>();
  members.forEach((m) => counts.set(m.company_id, (counts.get(m.company_id) ?? 0) + 1));
  return companies.map((c) => ({ ...c, member_count: counts.get(c.id) ?? 0 }));
}

export async function adminSetVerification(companyId: string, status: Verification) {
  unwrap(await client().rpc("admin_set_company_verification", { p_company: companyId, p_status: status }));
}

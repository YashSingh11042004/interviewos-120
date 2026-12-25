// Row and enum types for the hiring portal. Mirrors docs/hiring-platform.md (snake_case = DB columns).

export const ROLES = ["candidate", "hr", "freelance", "client", "admin"] as const;
export type Role = (typeof ROLES)[number];

export const MEMBER_ROLES = ["owner", "recruiter"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const VERIFICATIONS = ["pending", "verified", "rejected"] as const;
export type Verification = (typeof VERIFICATIONS)[number];

export const EMPLOYMENT_TYPES = ["full_time", "part_time", "contract", "intern"] as const;
export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];

export const WORK_MODES = ["onsite", "hybrid", "remote"] as const;
export type WorkMode = (typeof WORK_MODES)[number];

export const OPENING_STATUSES = ["draft", "open", "paused", "closed"] as const;
export type OpeningStatus = (typeof OPENING_STATUSES)[number];

export const STAGES = ["submitted", "screening", "interview", "selected", "joined", "rejected", "withdrawn"] as const;
export type Stage = (typeof STAGES)[number];

export const SUBMISSION_SOURCES = ["applied", "nominated"] as const;
export type SubmissionSource = (typeof SUBMISSION_SOURCES)[number];

export const EVENT_KINDS = ["created", "stage", "note"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];

export const INTERVIEW_MODES = ["video", "phone", "onsite", "take_home"] as const;
export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export const INTERVIEW_STATUSES = ["scheduled", "completed", "cancelled", "no_show"] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];

export const RECOMMENDATIONS = ["strong_yes", "yes", "no", "strong_no"] as const;
export type Recommendation = (typeof RECOMMENDATIONS)[number];

export const INCENTIVE_STATUSES = ["pending", "payable", "approved", "paid", "void"] as const;
export type IncentiveStatus = (typeof INCENTIVE_STATUSES)[number];

export const ONBOARDING_KINDS = ["form", "document", "acknowledgement", "task"] as const;
export type OnboardingKind = (typeof ONBOARDING_KINDS)[number];

export const FIELD_TYPES = ["text", "textarea", "number", "date", "select", "checkbox", "url"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export const CASE_STATUSES = ["active", "completed", "cancelled"] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const ITEM_STATUSES = ["pending", "submitted", "approved", "rejected"] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export interface OnboardingField {
  key: string;
  label: string;
  type: FieldType;
  required: boolean;
  options?: string[];
}

export interface Profile {
  id: string;
  role: Role;
  display_name: string | null;
  full_name: string | null;
  start_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface Company {
  id: string;
  name: string;
  website: string | null;
  industry: string | null;
  location: string | null;
  about: string | null;
  verification: Verification;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CompanyMember {
  company_id: string;
  user_id: string;
  role: MemberRole;
  created_at: string;
}

export interface CandidateProfile {
  user_id: string;
  headline: string | null;
  summary: string | null;
  location: string | null;
  years_experience: number | null;
  expected_ctc_lpa: number | null;
  skills: string[];
  resume_url: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  contact_email: string | null;
  open_to_work: boolean;
  discoverable: boolean;
  updated_at: string;
}

export interface JobOpening {
  id: string;
  company_id: string;
  created_by: string | null;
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
  created_at: string;
  updated_at: string;
}

export interface OnboardingTemplate {
  id: string;
  company_id: string;
  name: string;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}

export interface OnboardingTemplateItem {
  id: string;
  template_id: string;
  position: number;
  kind: OnboardingKind;
  title: string;
  description: string;
  required: boolean;
  due_days: number | null;
  fields: OnboardingField[];
}

export interface Submission {
  id: string;
  opening_id: string;
  candidate_id: string;
  source: SubmissionSource;
  referrer_id: string | null;
  stage: Stage;
  note: string;
  match_score: number | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  stage_changed_at: string;
}

export interface SubmissionEvent {
  id: number;
  submission_id: string;
  actor_id: string | null;
  kind: EventKind;
  from_stage: Stage | null;
  to_stage: Stage | null;
  body: string;
  created_at: string;
}

export interface Interview {
  id: string;
  submission_id: string;
  scheduled_at: string;
  mode: InterviewMode;
  interviewer: string | null;
  meeting_url: string | null;
  status: InterviewStatus;
  rating: number | null;
  recommendation: Recommendation | null;
  feedback: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Candidate-safe view of an interview (no rating, recommendation, feedback or interviewer). */
export interface MyInterview {
  interview_id: string;
  opening_title: string;
  company_name: string;
  scheduled_at: string;
  mode: InterviewMode;
  meeting_url: string | null;
  status: InterviewStatus;
}

export interface Incentive {
  id: string;
  submission_id: string;
  referrer_id: string;
  company_id: string;
  amount_inr: number;
  status: IncentiveStatus;
  payment_reference: string | null;
  paid_at: string | null;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OnboardingCase {
  id: string;
  submission_id: string;
  company_id: string;
  candidate_id: string;
  template_id: string | null;
  status: CaseStatus;
  target_join_date: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OnboardingItem {
  id: string;
  case_id: string;
  position: number;
  kind: OnboardingKind;
  title: string;
  description: string;
  required: boolean;
  due_on: string | null;
  fields: OnboardingField[];
  status: ItemStatus;
  response: Record<string, unknown>;
  submitted_at: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string;
}

export interface Notification {
  id: string;
  user_id: string;
  title: string;
  body: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
}

export interface CompanyInvite {
  company_id: string;
  code: string;
}

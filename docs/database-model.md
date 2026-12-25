# Database model

Full marketplace detail: `docs/marketplace.md`. This page lists the Resume Vault tables added in migration `0010` and the relationships to the existing schema.

## Existing (migrations 0001–0005)
`profiles`, `companies`, `company_invites`, `company_members`, `candidate_profiles`, `job_openings`, `onboarding_templates`, `onboarding_template_items`, `submissions`, `submission_events`, `interviews`, `incentives`, `onboarding_cases`, `onboarding_items`, `notifications`, view `my_interviews`, and prep-era tables from `0001` and `0002`.

## Marketplace (migrations 0006–0009)
27 tables and 5 views, for example `freelance_profiles`, `recruiter_candidates`, `hiring_requirements`, `recruiter_submissions`, `recruiter_bonus_records`, `client_profiles`, `projects`, `proposals`, `project_awards`, `project_milestones`, `project_reviews`, `disputes`, `audit_events`.

## Resume Vault (migration 0010)

| Table | Purpose | Key constraints |
| --- | --- | --- |
| `company_candidates` | Company-owned candidate record | `company_id` (tenant); email format check (lower case); phone digits 7–15; https links; experience 0–60; `status` active or merged; merged requires `merged_into_id`; consent requires a recorded time |
| `company_candidate_compensation` | Current and expected pay, held apart from the profile | Primary key candidate; range 0–1000 LPA; read only by owner and assigned recruiter |
| `resume_documents` | Resume versions | Unique `storage_path`; unique `(candidate_id, version)`; one latest per candidate (partial unique index); MIME whitelist (PDF, DOCX); size 1 byte to 10 MB; SHA-256 format |
| `candidate_events` | Timeline (created, updated, resume added, consent granted or withdrawn, duplicate kept separate, merged) | Kind check |

Indexes: company and status; email and phone per company; GIN on skills and tags; resume version order.

## Functions (RPCs) added
`find_company_duplicates`, `save_company_candidate`, `register_resume_version`, `set_candidate_consent`, `merge_company_candidates`, `search_company_candidates`, plus helpers `can_see_compensation` and `vault_upload_allowed`.

## Storage
Bucket `marketplace-private` (private, 25 MB limit, MIME whitelist). Vault objects: `vault/<company>/<candidate>/<name>`. Read and insert policies on `storage.objects` for these names.

## Data protection notes
- Nothing is hard-deleted by the merge; the merged record keeps its history and points to the kept record.
- Compensation is not copied during a merge.
- Demo data carries `source = 'demo-seed'` and the `[DEMO]` name prefix, and is removed by `supabase/seed/demo-reset.sql`.

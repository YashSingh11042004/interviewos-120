# API reference

The application talks to Supabase: table reads (PostgREST, under RLS), RPC calls, and Storage. There is no custom HTTP API in the web app. The FastAPI engine service has its own endpoints (see below).

## Resume Vault RPCs

| Function | Parameters | Returns | Who may call | Errors (examples) |
| --- | --- | --- | --- | --- |
| `find_company_duplicates` | `p_email text`, `p_phone text` | rows: candidate id, name, title, matched_on, status | Company members | "Only company members can search the vault" |
| `save_company_candidate` | `p_candidate uuid or null`, `p jsonb`, `p_keep_separate_reason text` | candidate id | Company members (compensation: owner or assigned recruiter) | "Possible duplicate…", "Enter a valid email address", "Only the owner or the assigned recruiter…", "This record was merged…" |
| `register_resume_version` | `p_candidate`, `p_path`, `p_name`, `p_mime`, `p_size`, `p_sha256` | version number | Company members | "This exact file is already stored…", "Invalid file location" |
| `set_candidate_consent` | `p_candidate`, `p_status` (granted or withdrawn), `p_basis` | void | Company members | "Record how consent was obtained…", "Consent is already…" |
| `merge_company_candidates` | `p_keep`, `p_merge`, `p_reason` (10+ characters) | void | Company members | "Choose two different candidates…", "Only active candidates can be merged…" |
| `search_company_candidates` | `p_filters jsonb`, `p_sort`, `p_page`, `p_page_size` (max 50) | rows with `total_count` | Company members | — |

Filter keys for search: `q`, `skills_all`, `skills_any`, `min_years`, `max_years`, `location`, `availability`, `tag`, `consent`, `source`.

## Marketplace and hiring RPCs
See `docs/marketplace.md` section 7 and the migrations `0005` and `0008`.

## Storage
Bucket `marketplace-private`. Upload path rules: `vault/<company>/<candidate>/<name>` (members only); `resumes/<candidate>/…`, `projects/<project>/…`, `avatars/<user>/…`, `logos/<company>/…` (see `0009`). Downloads use short-lived signed URLs.

## Engine service (FastAPI, not used by the UI)
`GET /health`, `POST /revision/review`, `POST /schedule/plan`, `POST /readiness`. Interactive docs when running: `/docs`.

# Product overview

InterviewOS-120 is one web platform with two parts that share accounts, notifications and the database.

1. **Interview preparation (browser, no account).** A 120-day plan with a daily four-hour budget, a DSA bank, an interview simulator with a deterministic rubric, spaced revision, a job tracker and analytics. Data stays in the browser unless the user turns on sync.
2. **Hiring and marketplaces (portal, requires a Supabase project).**
   - Company hiring: openings, pipeline, interviews, onboarding, referral incentives.
   - Resume Vault: company-owned candidate records with private resume versions, consent, duplicate detection, merge, search and a match explanation.
   - Freelance recruiter marketplace: recruiters submit consenting candidates to company requirements; bonus ledger with explicit states.
   - Client project marketplace: clients compare private proposals, award one vendor, track milestones and review each other.
   - Platform administration: verification, disputes, moderation, audit log, live metrics.

What it is not: a job board, an AI screening product, a payment processor, or a source of hiring outcomes. Every number shown comes from the database; none is hard-coded.

For the feature-by-feature status, read `docs/feature-matrix.md`. Limitations are in `docs/known-limitations.md`.

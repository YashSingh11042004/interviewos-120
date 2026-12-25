# Known limitations

Read this before demonstrating or selling the product. Each item is a real gap in the current code.

## Product scope
- Of the 48 features in the brief, 8 are verified by automated tests (6 built in this change, 2 existing and verified). 28 exist only in part, 8 are not built, and 4 are blocked by external dependencies. Full detail: `docs/feature-matrix.md`.
- No plans, subscriptions, trials, entitlements or billing. Pricing in any document is not validated.
- No public careers portal, no offers, no interview scorecards, no calendar sync, no invoices, no payments of any kind.
- No AI features. Matching is deterministic and only explains recorded fields.
- No resume parsing or OCR. Candidates are entered manually; resume files are stored and versioned.
- No email, SMS or push notifications; notifications are in the app only.
- One company per user account.

## Data and privacy
- Resume and candidate data is protected by policy and tested for the main paths, but there is no legal review, retention schedule, data export or deletion workflow.
- Removing a stored file is a support task; clients cannot delete objects.
- Compensation is restricted to the owner and assigned recruiter; the rule has not been reviewed for legal or HR policy.
- Demo data is fictional and labeled, but the seed is small (3 companies, 5 jobs, 50 candidates).

## Quality
- No browser end-to-end tests. The new vault and marketplace screens are type-checked, linted and built, and their rules are tested in the database, but the screens have not been clicked through in a browser.
- The database tests need Postgres 16 (Docker in this repository).
- Load and performance have not been measured. Several lists beyond the paged ones are not paged.

## Operations
- No hosting configuration in the repository; no production deployment has been performed.
- Supabase project setup (auth settings, storage bucket, migrations) is manual; see `docs/setup-and-deployment.md`.

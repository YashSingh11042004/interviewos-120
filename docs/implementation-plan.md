# Implementation plan

Goal: the 48-feature platform in the brief. This plan orders the work by dependency and records what this change completed.

## Phases and status

| Phase | Scope | Status |
| --- | --- | --- |
| 0. Audit and research | Repo audit, research with sources, competitive analysis, feature matrix | Done (docs/product-research.md, docs/competitive-analysis.md, docs/repo-audit.md, docs/feature-matrix.md) |
| 1. Shared foundation | Tenant model, roles, entitlements, onboarding, design system, navigation, audit | Partly done: roles and audit exist; entitlements, onboarding wizard and design system tokens are not built |
| 2. HR and Resume Vault | Jobs, candidate profiles, resume storage, parsing, search, duplicates, talent pools, pipeline, interviews, offers | Resume Vault done (F13, F14, F16, F17, F19, F20 timeline). Parsing (F15) blocked by provider choice. Talent pools, scorecards, offers, careers page not built |
| 3. Recruiter marketplace | Profiles, mandates, access, submissions, tracking, fee ledger, disputes | Built in PR #3, except mandate access requests and submission checklist |
| 4. Project marketplace | Projects, vendor profiles, proposals, comparison, meetings, awards, milestones, invoices, reviews | Built in PR #3, except invoices and payment tracking (F40) |
| 5. Shared intelligence and operations | Messaging, notifications, automation, analytics, admin, import and export, privacy | Partly: messaging per proposal and notifications exist. Automation, CSV import and export, data-lifecycle workflows not built |
| 6. Commercial readiness | Landing page, pricing configuration, trial onboarding, demo, sales docs | Demo seed and reset scripts only. Landing, pricing, trial and product tour not built |
| 7. Verification and hardening | Tests, end-to-end workflows, tenant isolation, responsive UI, performance | Database and unit tests added; no browser end-to-end tests; no load tests |

## Next steps in dependency order
1. Scorecards and interview panel (F10, F11) on top of existing interviews.
2. Offer entity and approvals (F12), then hire conversion linked to the vault record (no duplicate candidate).
3. Public careers portal with consent capture (F08), reusing the vault and resume storage.
4. Resume parsing through an adapter with a manual fallback (F15), after a provider decision.
5. Plans and entitlements (F03), then onboarding wizard (F04).
6. Invoices and payment records (F40) after business terms are decided.
7. Browser end-to-end tests for the four journeys in the brief.

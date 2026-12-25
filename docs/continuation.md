# Continuation

State at the end of this change: the Resume Vault (F13, F14, F16, F17, F19, F20 timeline) is built, tested in the database and unit tests, and type-checked, linted and built. The rest of the 48-feature brief is not finished. Do not describe the platform as complete.

## Completed in this change
- Research with sources: `docs/product-research.md`, `docs/competitive-analysis.md`.
- Audit and planning: `docs/repo-audit.md`, `docs/feature-matrix.md`, `docs/implementation-plan.md`, `docs/architecture.md`.
- Resume Vault: migration `supabase/migrations/0010_resume_vault.sql`; pages `src/app/portal/hr/vault/` (list, new, detail); components `src/components/vault/CandidateForm.tsx`; API `src/lib/vault/api.ts`; rules `src/lib/vault/domain.ts`.
- Navigation entry "Resume Vault" for company members.
- Demo seed and reset: `supabase/seed/demo-seed.sql`, `supabase/seed/demo-reset.sql`.
- Tests: `supabase/tests/vault.test.mjs` (11), `src/lib/vault/domain.test.ts` (6).
- Documents: all sixteen files listed in the brief, with honest status.

## Next tasks, in order
1. Interview scorecards (F11) and interview panel and conflict checks (F10). Reuse `interviews` and the feedback fields; add templates and per-reviewer scorecards.
2. Offers (F12): an offer entity with states draft, approved, sent, accepted, declined, expired; link to the vault record so hiring does not create a duplicate candidate.
3. Public careers portal (F08) with consent capture; uses the vault and private resume storage.
4. Resume parsing (F15) behind an adapter with a manual fallback. Decide the provider first (see `docs/product-research.md`).
5. Entitlements and plans (F03), then the onboarding wizard (F04). Payment provider only with approved terms.
6. Invoices and payment records (F40) after business rules are agreed.
7. Browser end-to-end tests for the four journeys in the brief (Playwright or similar, added as a dependency with approval).
8. Demo seed extension: marketplace requirements, projects and proposals (brief asks for at least 15 jobs and 8 project opportunities).

## Commands
```bash
npm test
npm run typecheck && npm run lint && npm run build
docker run -d --name ios-pg -e POSTGRES_PASSWORD=postgres -p 55432:5432 postgres:16-alpine
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/postgres npm run test:db
```

## Blockers
- Resume parsing and OCR: no provider chosen; no credentials in the repository.
- Payments, invoices and escrow: need business terms and a payment provider; not built.
- Email, calendar and SSO: need provider accounts.
- Legal review: consent, retention and compensation handling need review before real customer data.
- Pricing: not validated; no packaging decision.

## Relevant files
`supabase/migrations/0006–0010`, `src/lib/vault/`, `src/components/vault/`, `src/app/portal/hr/vault/`, `src/lib/marketplace/`, `supabase/tests/vault.test.mjs`, `docs/feature-matrix.md`.

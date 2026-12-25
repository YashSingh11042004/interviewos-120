# Testing report

Run on 25 December 2026 against the working tree of `feature/resume-vault` (Resume Vault change on top of `main` at `18833b1`).

## Results

| Check | Command | Result |
| --- | --- | --- |
| Type check | `npx tsc --noEmit` | exit 0, no errors |
| Lint | `npx eslint` | exit 0, no errors, no warnings |
| Unit tests | `npx vitest run` | 7 files, **79 tests passed** |
| Database tests (RLS, RPCs, vault, marketplace, demo seed) | `TEST_DATABASE_URL=… npm run test:db` on Postgres 16 | **121 tests passed, 0 failed** |
| Production build | `npm run build` | exit 0; all routes built, including the vault pages |

Database breakdown (files in `supabase/tests`): existing hiring and prep tests 71; marketplace 39; Resume Vault 11 (including the demo seed round trip).

## What the database tests cover for the Resume Vault
- Creating a candidate with normalized email, phone digits, de-duplicated skills and tags.
- Tenant isolation: another company cannot read, search or change a record.
- Duplicate check on create: refused without a reason; kept separate with a reason recorded in the timeline.
- Compensation: visible to the owner and assigned recruiter; refused to other members.
- Resume storage: private object access; another company cannot read or upload into the folder; the owning company can upload.
- Resume versions: numbering, latest flag, refusal of an identical file.
- Consent: a basis is required; invalid status refused; withdrawal after grant; both written to the timeline.
- Merge: needs a reason; nothing deleted; blanks filled; merged records hidden from search; audit row written.
- Search: AND filters, OR skill mode, paging totals, no compensation in results.
- Invalid input: short name, invalid email, invalid phone length, non-https links.
- Demo seed: loads 3 companies, 50 candidates and 5 jobs; the reset removes only demo data.

## What is not tested
- No browser end-to-end tests. The vault pages were type-checked, linted and built, but not clicked through in a browser.
- Storage uploads were not tested against a live Supabase bucket; storage rules were tested against the test stub.
- No performance or load testing.
- No accessibility audit beyond labels and the lint rules in use.

## Feature status counts (from docs/feature-matrix.md)
Implemented and tested 6; existing and verified 2; existing but incomplete 28; new implementation 8; blocked by external dependency 4 (one marked with the SSO and custom-domain dependency).

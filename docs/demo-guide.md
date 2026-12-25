# Demo guide

Status: partial. The demo seed covers the Resume Vault and company accounts only. The four end-to-end journeys in the brief are not fully seeded or scripted yet; see `docs/feature-matrix.md`.

## Start
```bash
npm run dev
```
Apply migrations to a demo project (see `docs/setup-and-deployment.md`), then:
```bash
psql "$DATABASE_URL" -f supabase/seed/demo-seed.sql
```
The seed creates:
- 3 demo companies named `[DEMO] …`, each verified, with an owner account.
- 3 demo recruiters (company members) joined with each company's invite code.
- 5 open jobs across the companies.
- 50 fictional candidates tagged `demo-seed`, with varied skills, experience and availability; some have granted consent.

Demo accounts use the addresses `owner.a@demo.invalid`, `owner.b@demo.invalid`, `owner.c@demo.invalid` and `recruiter1@demo.invalid` to `recruiter3@demo.invalid`. Set their passwords in your auth settings before use. Do not use these accounts with real data.

## Demonstrate the Resume Vault
1. Sign in as `owner.a@demo.invalid` and open Resume Vault.
2. Search by skill ("node", "sql") with "has all" or "has any", minimum experience and availability.
3. Open a candidate: profile, compensation (owner only), consent, timeline.
4. Upload a PDF or DOCX resume; upload the same file again to see the duplicate refusal.
5. Add a candidate with the same email as an existing one to see the duplicate check and the "keep separate" reason.
6. Merge two records with a reason; the merged record disappears from search but keeps its history.
7. Choose a job to see the deterministic match explanation (no status is changed).

## Demonstrate the freelance recruiter and the project marketplace
Use the marketplace flows described in `docs/marketplace.md` (sections 2 and 3) with accounts you create. The seed does not yet create marketplace requirements, projects or proposals.

## Reset demo data
```bash
psql "$DATABASE_URL" -f supabase/seed/demo-reset.sql
```
The reset removes only records with the `demo-seed` source tag, companies named `[DEMO] …`, and accounts ending in `@demo.invalid`.

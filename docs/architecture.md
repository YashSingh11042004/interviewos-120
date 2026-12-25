# Architecture

## Shape
One Next.js application with four areas: the preparation app (`/`, local-first), the portal (`/portal`, role-based), the consent page (`/consent/[token]`, public), and the marketing-free demo data. Supabase provides Postgres, Auth, Storage and RPC. A separate FastAPI service exists for the prep engine and is not used by the UI.

## Data flow
- Pages call typed API modules (`src/lib/hiring/api.ts`, `src/lib/marketplace/api.ts`, `src/lib/vault/api.ts`). Pages never call Supabase directly.
- Writes that change state go through security-definer RPCs. Each RPC checks the caller, the allowed transition, writes an audit event where relevant, and notifies the other side.
- Reads use row-level security. Tables are granted to `authenticated` only; no anonymous access to tenant data.
- Files live in the private bucket `marketplace-private`. Object names carry the owning tenant (`vault/<company>/<candidate>/…`). Reads check the same membership rules as the tables. No public URLs are issued; links are short-lived signed URLs.

## Tenancy
- Tenant = company (`companies`). Membership = `company_members` (one company per user account).
- Every vault record has `company_id`. Policies and RPCs derive the company from the caller's membership, never from client input.
- Cross-tenant sharing happens only through explicit relationships: a freelance submission (consent plus submission), a project bid (proposal row), or an award. Broad tenant bypass is not used.

## Business rules
- Authoritative in SQL (migrations 0003–0010). TypeScript modules (`domain.ts`) mirror the rules for instant feedback; the server result always wins.
- Money is stored as numeric amounts with explicit currency (projects, proposals, awards, bonuses). Percentage bonuses use CTC (LPA) × percent × 100,000 INR, computed once at offer.

## Module map
- Hiring: `0003` schema, `0004` RLS, `0005` RPCs.
- Marketplace: `0006` schema, `0007` RLS, `0008` RPCs, `0009` storage.
- Resume Vault: `0010` schema, RLS, RPCs (duplicate check, save, resume version, consent, merge, search) and storage policies.
- Demo: `supabase/seed/demo-seed.sql` and `demo-reset.sql` (fictional, labeled).

## Non-goals in this change
No payment processing, no outbound email, no calendar sync, no AI calls, no custom domains or SSO.

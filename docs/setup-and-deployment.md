# Setup and deployment

## Local development
```bash
npm install
cp .env.example .env.local      # then set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                     # http://localhost:3000
npm test                        # unit tests
npm run typecheck && npm run lint && npm run build
```

Without the two variables the prep app works and the portal shows a setup notice.

## Database tests
```bash
docker run -d --name ios-pg -e POSTGRES_PASSWORD=postgres -p 55432:5432 postgres:16-alpine
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/postgres npm run test:db
```
The test helper drops and recreates the `public` and `auth` schemas of the database it is given. Use a throwaway database only.

## Supabase project (manual)
1. Create a project. Enable email sign-up as required by your policy.
2. Apply migrations `supabase/migrations/0001` to `0010` in order (SQL editor). Note: the repository has no Supabase CLI configuration, so `supabase db push` needs setup that is not included.
3. Storage: the migration `0009` inserts the private bucket `marketplace-private`. Confirm it exists and is private.
4. Promote a platform admin only in SQL: `update profiles set role = 'admin' where id = '<user id>';`.
5. Apply `supabase/seed/demo-seed.sql` only to a demo project. Remove with `supabase/seed/demo-reset.sql`.

## Hosting
Not configured in this repository. `next build` succeeds; a host must run `next start` or an equivalent, with the two public variables set. The FastAPI engine has a Dockerfile but is not deployed or used by the UI.

## Security checklist before real customer data
- Confirm RLS is enabled on every table (`select relname from pg_class where relrowsecurity = false and relnamespace = 'public'::regnamespace and relkind = 'r';` should return only tables you expect).
- Confirm the storage bucket is private.
- Never commit `.env*` files; `.env.example` holds placeholders only.
- Legal review of consent, retention and compensation handling (see `docs/known-limitations.md`).

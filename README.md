# InterviewOS 120

120-day AI Engineer / GenAI / Software Engineer interview prep app (Next.js App Router, TypeScript strict, Tailwind, Recharts, Motion).

**Cost: free only.** No paid APIs or keys are used. Data is stored in browser localStorage; `supabase/migrations/0001_init.sql` (free tier) is provided with RLS for a later sync stage.

## Built
All 21 sidebar modules are implemented and local-first (browser localStorage, no accounts, no paid services):
- 120-day curriculum + Today's Mission (timers, defer/carry-over, notes, complete-day), scheduler, Roadmap.
- DSA: 140 problems, progressive hints, locked solution, attempt logging into spaced repetition.
- Revision Center (1/3/7/14/30, weak items repeat), Overview + Analytics from real data, evidence-based readiness.
- Interview Simulator: 90 questions / 15 categories, timer, rubric with anti-inflation caps (deterministic, no LLM).
- Job Tracker, Company Research, Resume Studio (ATS checker, templates), Projects (36 milestones), System Design docs.
- Video Library (add-your-own YouTube links; none prefilled because IDs can't be verified offline), Notes, topic hubs.
- Export / Print (window.print) for mission, week, roadmap, DSA sheet, resume checklist; Settings (JSON export/import/reset).

## Also added
Monaco editor (interview + DSA), keyboard shortcuts (g then o/t/r/d/i/j/v/a, ? for help), opt-in browser reminders, optional Supabase sign-in + manual cloud sync (off unless env vars are set; see .env.example), docs link checker (scripts/check-links.mjs). 4 dead doc links were found and fixed.

## Still not done / unverified
- Supabase sync has not been tested against a live project; there is no automatic sync, only manual push/pull.
- LeetCode slugs/numbers in the DSA bank are from memory and not verified. Check them before relying on them.
- Video Library ships empty: video IDs cannot be verified offline, so add your own.
- shadcn/ui not used; not browser/manually tested beyond lint, types, unit tests and a production build.

## Run
```
npm run dev | npm test | npm run build
```

## Optional: Supabase cloud sync (free tier)
The app works fully without this. To enable manual push/pull sync:
1. Create a free Supabase project; run `supabase/migrations/0001_init.sql` and `0002_user_state.sql` in the SQL editor.
2. Copy `.env.example` to `.env.local` and fill `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
3. In Auth settings add your site URL (e.g. http://localhost:3000/settings) as a redirect URL.
4. Sign in at `/login`, then use Settings > Cloud sync: "Push local data to cloud" or "Pull from cloud". You pick the direction; there is no automatic merge.

Shortcuts: `g` then o/t/r/d/i/j/v/a to navigate, `?` for help. Reminders (Settings) only run while the app is open.

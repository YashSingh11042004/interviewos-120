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

## Not done (honest gaps)
- Supabase auth/sync: schema + RLS in supabase/migrations is written but NOT wired or tested; there is no sign-in. Data is per-browser.
- Monaco editor (plain textarea used), shadcn/ui, keyboard shortcuts, notifications/reminders.
- Curated verified video list; docs/LeetCode links written from memory and not link-checked.
- Not browser/manual tested beyond lint, types, 34 unit tests and a production build.

## Run
```
npm run dev | npm test | npm run build
```

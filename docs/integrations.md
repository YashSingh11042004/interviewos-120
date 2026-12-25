# Integrations

| Integration | Status | Notes |
| --- | --- | --- |
| Supabase (Postgres, Auth, Storage) | Implemented and tested | Required. Configured with two public environment variables |
| Resume parsing or OCR provider | Blocked by external dependency | No provider chosen, no credentials. Manual entry is the fallback. Research of options: `docs/product-research.md` |
| AI model providers (extraction, drafting, matching, summaries) | Blocked by external dependency | Not built. No keys are read or stored by the app |
| Payment provider | Blocked by external dependency | Not built. Bonus and milestone payments are recorded by reference only |
| Email provider | Blocked by external dependency | Not built. Supabase sends its own account confirmation emails when enabled |
| Calendar (Google, Microsoft) | Blocked by external dependency | Not built. Meetings store a time and an https link |
| Identity provider (SSO) | Blocked by external dependency | Not built |
| Custom domains | Blocked by external dependency | Not built |
| ATS connectors | New implementation | Not started |

No secret values are stored in the repository. Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are read by the web app, and both are public by design.

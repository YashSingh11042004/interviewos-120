# Sales playbook

Status: draft. Pricing and packaging are not decided. No market pricing has been validated, and no revenue figures exist.

## One-line pitch
One portal for hiring, talent records and project vendors, where candidate consent, private bids and recorded fees are enforced by the database.

## Segments and the module each one needs
- Startups and growing companies: Resume Vault and company hiring (once the pipeline additions in `docs/implementation-plan.md` are built).
- HR departments: Resume Vault, duplicate control, audit history.
- Recruitment agencies and freelance recruiters: freelance marketplace with consent and a fee ledger.
- Software agencies and AI or automation vendors: project marketplace with private proposals and awards.
- Enterprise buyers: audit, privacy controls, role rules. Enterprise features (SSO, custom domains, retention automation) are not built.

## Differentiation (hypotheses to test with buyers)
- Candidate consent is recorded with a basis and enforced by the database before any submission.
- Compensation is restricted by rule, not just hidden in the interface.
- Money states are explicit and payments are recorded by reference; the product does not move funds.

Competitors and sources: `docs/competitive-analysis.md`.

## Common objections and honest answers
- "Do you parse resumes?" Not yet. Entry is manual and files are stored and versioned. Parsing needs a provider decision.
- "Do you have scorecards and calendar sync?" Not yet.
- "Do you take payments?" No. Bonuses and milestones are recorded by reference.
- "Is it compliant with privacy law?" Not claimed. Legal review is required; see `docs/known-limitations.md`.
- "What does it cost?" Not decided. Use the official price of a competitor only with its source and date.

## Demo scripts
- 5 minutes: Resume Vault search, a duplicate check, a consent record, a match explanation.
- 15 minutes: add the freelance marketplace and the project award flow (see `docs/demo-guide.md`; the marketplace flows are created manually).

## Onboarding checklist (for a pilot)
1. Create the company and invite recruiters with the code.
2. Add jobs.
3. Load existing candidates; record consent basis for each.
4. Agree on who may see compensation (owner and assigned recruiter by default).
5. Review the audit log weekly.

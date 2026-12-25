# Competitive analysis

Sources and dates are in `docs/product-research.md`. This compares workflows, not feature lists. It is written from desk research only, so differentiation claims are hypotheses to test with buyers.

## Positioning of InterviewOS-120 as it exists after this change

| Dimension | Typical ATS (Greenhouse, Lever, Ashby) | Agency CRM (Recruiterflow) | Freelance marketplaces (Upwork, Toptal) | InterviewOS-120 |
| --- | --- | --- | --- | --- |
| Core buyer | Company talent team | Recruitment agency | Company buying talent or services | Companies, freelance recruiters, clients and vendors on one platform |
| Pipeline | Yes, configurable | Yes | Proposal pipeline | Recruiter submissions and company project proposals |
| Structured evaluation | Scorecards (vendor-claimed) | Varies | Ratings | Interview feedback (rating, recommendation); scorecards not built yet |
| Duplicate handling | Prevention plus merge | Varies | Not applicable | Duplicate check on email and phone is planned; not built yet |
| Recruiter marketplace with consent and fee ledger | Not a core feature | Not a core feature | Not applicable | Built (consent tokens, duplicate refusal, bonus ledger) |
| Project bidding with private proposals and awards | Not applicable | Not applicable | Core (marketplace model) | Built (private proposals, revisions, one award per project, milestones, reviews) |
| Platform-run commission | Not applicable | Not applicable | Core revenue | Configuration only; no payment processing |

## Where differentiation is plausible

1. **One account system for both hiring and project work.** A company can run its own hiring and also buy services. Competitors separate these products. Unproven: whether buyers want one vendor for both.
2. **Consent-first candidate sharing.** Freelance recruiters submit only candidates who have granted consent, through a token link that works without an account. Most ATS products assume the company already holds the candidate record.
3. **Auditable money trail without fake payments.** Bonus and milestone states are explicit, and payments are recorded by reference only. Buyers who worry about fund custody get an honest boundary.

## Where competitors are ahead (honest)

- Scorecards, interview kits and calendar sync are mature in Greenhouse, Lever and Ashby. This product has feedback records only.
- Duplicate detection and merge are mature in Ashby. This product does not yet have them.
- Resume parsing and AI matching are offered by vendors and by LeverTRM-style products. This product has none of these yet.
- Marketplace trust (reviews at scale, verification programmes, payments) is mature on Upwork and Toptal. This product has verification flags, reviews and no payments.

## Pricing

No validated pricing is recorded. The one verified official price found is Recruiterflow's USD 149 per user per month Platform plan (https://recruiterflow.com/pricing, checked 25 Dec 2026). The product's own plans must be set by the business; example prices are not market data.

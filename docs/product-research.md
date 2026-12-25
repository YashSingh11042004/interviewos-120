# Product research

Checked: 25 December 2026, using the web search tool (standard mode, six queries). Sources are vendor pages, review sites and comparison blogs unless stated. Vendor claims are marked as such. Pricing is recorded only where a page states it, with the date checked.

Limits of this research: no full site audits, no demos, no paid tiers checked, no user interviews. Clutch was not covered by any result. Treat every figure here as a starting point to verify, not as market data.

## 1. Applicant tracking and structured hiring

**Greenhouse** (structured hiring, scorecards)
- Vendor claims interview kits and scorecards let teams agree on role requirements and judge candidates on shared criteria, and says the scorecard system is designed to reduce bias. Source: https://www.greenhouse.com/ats and https://www.greenhouse.com/structured-hiring (vendor).
- Vendor support guide describes structured hiring and scorecards: https://support.greenhouse.io/hc/en-us/articles/360039539772-Structured-hiring-guide (vendor).
- G2 reviewers praise customizable scorecards for consistent evaluation, and criticize the interface and scheduling. Source: https://www.g2.com/products/Greenhouse/reviews (user reviews, not verified).
- Process example: one customer handbook requires scorecards to be submitted before a debrief. Source: https://handbook.gitlab.com/handbook/hiring/greenhouse (customer document).
- Not verified: weighting options, pricing tiers.

**Lever** (pipeline, talent pools)
- Unified candidate pipeline with actions from the pipeline view; tags added automatically for source and job. Source: https://www.g2.com/products/lever/features and https://help.lever.co/hc/en-us/articles/20087304744477 (vendor/help centre).
- Talent pools, nurturing and rediscovery from the existing database. Source: https://www.lever.co/lever-trm/ (vendor).
- Vendor claims AI-ranked shortlists and match justification. Source: https://www.lever.co/ai-features (vendor).
- Mixed user feedback: missing career-site and candidate-management features; requests for clearer pipeline activity and easier data import. Source: https://g2.com/products/lever/reviews (user reviews).

**Ashby** (duplicate handling and rediscovery)
- Help centre: duplicate creation is prevented automatically in most cases; manual merge covers the rest. Source: https://docs.ashbyhq.com/how-do-i-merge-duplicate-candidate-profiles (vendor docs).
- Merge UI compares one duplicate at a time (product update). Source: https://www.ashbyhq.com/product-updates/updated-ui-for-merging-duplicate-candidates (vendor).
- Matching signals (names, emails, LinkedIn/GitHub/Twitter links) come from a secondary guide, not Ashby's own docs. Source: https://skima.ai/blog/marketplace-guides/candidate-rediscovery-in-ashby (third party, unverified against vendor docs).

**Recruiterflow** (agency CRM, pricing)
- Official site lists a Platform plan at USD 149 per user per month with ATS and CRM, and a separate AI plan with custom pricing. Source: https://recruiterflow.com/pricing (vendor), checked 25 Dec 2026.
- Review and listing sites show lower starting prices (about USD 119). These are third-party figures and likely out of date. Sources: https://www.g2.com/products/recruiterflow/pricing and https://www.capterra.com/p/165636/Recruiterflow/pricing/ (third party).

## 2. Freelance and project marketplaces

**Upwork** (fees, business model)
- Comparison sources report a variable fee model (0% to 15%) introduced in 2025, plus client-side processing and subscription fees. Source: https://www.upwork.com/resources/upwork-vs-toptal (vendor comparison) and https://wise.com/us/blog/upwork-vs-toptal-comparison (third party). Figures disagree between sources; confirm with Upwork's published terms before using any number.

**Toptal** (curated network)
- Third-party source reports fewer than 3 percent of freelancer applicants accepted through a multi-step screen, and a model where the client rate is higher than the freelancer rate. Source: https://flexiple.com/compare/toptal-vs-upwork (third party, unverified).

**Clutch**: not covered by these searches. A separate search is needed before any statement about its model.

## 3. Resume parsing

Providers that list PDF and DOCX parsing (vendor pages; pricing and accuracy not verified):
- Lightcast Parse API: https://docs.lightcast.io/lightcast-api/reference/overview-parse (vendor docs).
- Textkernel Parser (29 languages, column detection): https://textkernel.com/faq (vendor FAQ). Pricing page: https://www.textkernel.com/pricing.
- Rezi resume parsing API (vendor lists USD 0.40 per resume): https://www.rezi.ai/api/resume-parsing (vendor).
- ApyHub, APILayer and Apify actors: listed in third-party marketplaces, pricing and formats vary.

Practical notes recorded from these sources:
- Accuracy depends heavily on layout; scanned PDFs need OCR and parse less accurately.
- One provider's guidance recommends consent, secure storage and retention and deletion policies. Source: https://www.rezi.ai/api/resume-parsing (vendor guidance, read as a general principle).
- An open-source example uses PyMuPDF for PDF text and python-docx for DOCX text before any field extraction. Source: https://huggingface.co/spaces/gauravbox/TalentLensAI/raw/main/utils/parser.py (community code, not reviewed for licence).

## 4. What this means for InterviewOS-120

1. The buyer already compares workflows, not feature lists: pipeline, scorecards, duplicate handling and rediscovery are the baseline.
2. Duplicate prevention plus manual merge, with an audit of the merge, is a common pattern (Ashby). It is safer than silent overwrite, which the brief also requires.
3. Scorecards with shared criteria are a common expectation. They are not implemented yet (see feature matrix).
4. Resume parsing is commodity infrastructure. A reviewable, human-confirmed draft with a manual fallback is the defensible approach. Paid parsers should sit behind an adapter with explicit configuration.
5. Marketplaces differ on fee models. Any commission must be a configuration with approved business terms; the app should not assume one.
6. Pricing benchmarks are unreliable across sources. Pricing in this product stays configurable and labelled as example until approved.

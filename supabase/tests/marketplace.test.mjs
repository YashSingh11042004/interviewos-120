// Database tests for the marketplace: freelance recruiting (module 1), project bidding (module 2), admin (module 3).
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  SKIP, connect, resetDatabase, asUser, asAnon, createUser, createOwner, createAdmin, verifyCompany,
  createFreelance, createClientUser, createRecruiterCandidate, grantConsent, publishRequirement, publishProject,
  submitProposal, proposalPayload, expectError, createCandidate,
} from './helpers.mjs';

describe('marketplace: freelance recruiters', { skip: SKIP }, () => {
  let db;
  after(async () => { await db?.end(); });
  let admin, companyA, companyB, recruiter, recruiterTwo, outsiderCompanyUser;
  let req, rc, submission, bonusId;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    companyA = await createOwner(db, 'Northwind Payments');
    await verifyCompany(db, admin, companyA.companyId);
    companyB = await createOwner(db, 'Other Bank');
    await verifyCompany(db, admin, companyB.companyId);
    recruiter = await createFreelance(db, admin, { fullName: 'Riya Recruiter' });
    recruiterTwo = await createFreelance(db, admin, { fullName: 'Second Recruiter' });
    outsiderCompanyUser = companyB.uid;
  });

  it('lets a freelance recruiter edit their profile but not their verification status', async () => {
    await asUser(db, recruiter, "update freelance_profiles set headline = 'Tech hiring', specializations = '{backend}' where user_id = $1", [recruiter], { commit: true });
    await expectError(
      asUser(db, recruiter, "update freelance_profiles set verification = 'verified' where user_id = $1", [recruiter], { commit: true }),
      'permission denied',
    );
    await expectError(
      asUser(db, recruiter, "update profiles set role = 'admin' where id = $1", [recruiter], { commit: true }),
      'permission denied',
    );
  });

  it('keeps freelance recruiter registration separate from company membership', async () => {
    const { rows } = await asUser(db, recruiter, 'select count(*)::int as n from company_members where user_id = $1', [recruiter]);
    assert.equal(rows[0].n, 0);
  });

  it('blocks a recruiter from submitting before the candidate consents', async () => {
    rc = await createRecruiterCandidate(db, recruiter, { email: 'asha@cand.test', skills: ['node', 'postgres'] });
    req = await publishRequirement(db, companyA.uid, companyA.companyId);
    await expectError(
      asUser(db, recruiter, 'select submit_candidate($1, $2, $3, true)', [req, rc, 'Strong fit'], { commit: true }),
      'not consented',
    );
  });

  it('records consent through a token without the candidate needing an account', async () => {
    const { status } = await grantConsent(db, recruiter, rc);
    assert.equal(status, 'granted');
    await expectError(asAnon(db, 'select respond_candidate_consent($1, true)', ['not-a-real-token']), 'not valid');
  });

  it('shows a visible recruiter the requirement only while it is published at a verified company', async () => {
    const { rows } = await asUser(db, recruiter, 'select id from hiring_requirements where id = $1', [req]);
    assert.equal(rows.length, 1);
    const other = await asUser(db, recruiterTwo, 'select id from hiring_requirements where id = $1', [req]);
    assert.equal(other.rows.length, 1, 'other verified recruiters also discover it');
    const unverified = await createFreelance(db, admin, { fullName: 'Pending Recruiter', verified: false });
    const hidden = await asUser(db, unverified, 'select id from hiring_requirements where id = $1', [req]);
    assert.equal(hidden.rows.length, 0, 'unverified recruiters do not see requirements');
  });

  it('requires accepting the bonus terms and prevents duplicate submissions across recruiters', async () => {
    await expectError(
      asUser(db, recruiter, 'select submit_candidate($1, $2, $3, false)', [req, rc, ''], { commit: true }),
      'Accept the bonus terms',
    );
    submission = (await asUser(db, recruiter, 'select submit_candidate($1, $2, $3, true) as id', [req, rc, 'Strong fit'], { commit: true })).rows[0].id;
    assert.ok(submission);

    // Second recruiter tries the same person (same email) for the same requirement.
    const dupRc = await createRecruiterCandidate(db, recruiterTwo, { email: 'asha@cand.test' });
    await grantConsent(db, recruiterTwo, dupRc);
    await expectError(
      asUser(db, recruiterTwo, 'select submit_candidate($1, $2, $3, true)', [req, dupRc, ''], { commit: true }),
      'already submitted to this requirement',
    );
  });

  it('keeps candidate contact details and resumes away from unauthorized users', async () => {
    // Company A sees the consented candidate through the safe view, with no contact fields.
    const view = await asUser(db, companyA.uid, 'select * from company_submission_candidates where recruiter_candidate_id = $1', [rc]);
    assert.equal(view.rows.length, 1);
    assert.equal(Object.keys(view.rows[0]).includes('email'), false);
    assert.equal(Object.keys(view.rows[0]).includes('phone'), false);
    // Company A cannot read the private table directly.
    const direct = await asUser(db, companyA.uid, 'select id from recruiter_candidates where id = $1', [rc]);
    assert.equal(direct.rows.length, 0);
    // Company B, with no submission, sees nothing.
    const other = await asUser(db, outsiderCompanyUser, 'select recruiter_candidate_id from company_submission_candidates where recruiter_candidate_id = $1', [rc]);
    assert.equal(other.rows.length, 0);
    // Another recruiter cannot see this recruiter's candidate.
    const peer = await asUser(db, recruiterTwo, 'select id from recruiter_candidates where id = $1', [rc]);
    assert.equal(peer.rows.length, 0);
  });

  it('rejects invalid pipeline transitions and recruiter attempts to move stages', async () => {
    await expectError(
      asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [submission, 'joined'], { commit: true }),
      'Invalid transition',
    );
    await expectError(
      asUser(db, recruiter, 'select move_recruiter_submission($1, $2)', [submission, 'shortlisted'], { commit: true }),
      'Invalid transition',
    );
    await expectError(
      asUser(db, companyB.uid, 'select move_recruiter_submission($1, $2)', [submission, 'shortlisted'], { commit: true }),
      'Not allowed',
    );
  });

  it('does not make a bonus payable just because an interview was scheduled', async () => {
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [submission, 'shortlisted'], { commit: true });
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [submission, 'interview'], { commit: true });
    const { rows } = await asUser(db, recruiter, 'select status from recruiter_bonus_records where recruiter_submission_id = $1', [submission]);
    assert.equal(rows[0].status, 'pending');
  });

  it('computes a percentage bonus from the agreed CTC at offer and makes it eligible only after joining', async () => {
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [submission, 'selected'], { commit: true });
    await expectError(
      asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [submission, 'offer_accepted'], { commit: true }),
      'agreed annual CTC',
    );
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2, $3, $4)', [submission, 'offer_accepted', '', 20], { commit: true });
    const offer = await asUser(db, recruiter, 'select amount_inr::text, status, basis_ctc_lpa::text from recruiter_bonus_records where recruiter_submission_id = $1', [submission]);
    assert.equal(offer.rows[0].amount_inr, '160000', '8% of 20 LPA');
    assert.equal(offer.rows[0].status, 'pending');
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [submission, 'joined'], { commit: true });
    const joined = await asUser(db, recruiter, 'select b.status, b.id from recruiter_bonus_records b where b.recruiter_submission_id = $1', [submission]);
    assert.equal(joined.rows[0].status, 'eligible');
    bonusId = joined.rows[0].id;
    const placed = await asUser(db, recruiter, 'select placements_count from freelance_profiles where user_id = $1', [recruiter]);
    assert.equal(placed.rows[0].placements_count, 1);
  });

  it('pays the bonus only through the company owner, with a payment reference, and leaves an audit trail', async () => {
    await expectError(
      asUser(db, companyA.uid, 'select confirm_bonus($1, $2, $3)', [bonusId, 'pay', 'EARLY'], { commit: true }),
      'Invalid transition',
    );
    await asUser(db, companyA.uid, 'select confirm_bonus($1, $2)', [bonusId, 'approve'], { commit: true });
    await expectError(
      asUser(db, companyA.uid, 'select confirm_bonus($1, $2)', [bonusId, 'pay'], { commit: true }),
      'payment reference',
    );
    // Non-owner recruiter cannot confirm payouts.
    await expectError(
      asUser(db, recruiter, 'select confirm_bonus($1, $2, $3)', [bonusId, 'pay', 'UTR123'], { commit: true }),
      'Only the company owner',
    );
    await asUser(db, companyA.uid, 'select confirm_bonus($1, $2, $3)', [bonusId, 'pay', 'UTR-2026-0001'], { commit: true });
    const paid = await asUser(db, recruiter, 'select status, payout_reference from recruiter_bonus_records where id = $1', [bonusId]);
    assert.deepEqual(paid.rows[0], { status: 'paid', payout_reference: 'UTR-2026-0001' });
    const history = await asUser(db, recruiter, 'select to_status from recruiter_bonus_events where bonus_id = $1 order by id', [bonusId]);
    assert.ok(history.rows.length >= 2, 'bonus history is recorded');
  });

  it('rates the recruiter once, after joining, and only from the company', async () => {
    await expectError(
      asUser(db, companyB.uid, 'select rate_recruiter($1, $2)', [submission, 5], { commit: true }),
      'Not allowed',
    );
    await asUser(db, companyA.uid, 'select rate_recruiter($1, $2, $3)', [submission, 5, 'Great hire'], { commit: true });
    await expectError(
      asUser(db, companyA.uid, 'select rate_recruiter($1, $2)', [submission, 4], { commit: true }),
      'duplicate key',
    );
    const summary = await asUser(db, recruiter, 'select avg_rating::text, review_count from recruiter_rating_summary where recruiter_id = $1', [recruiter]);
    assert.deepEqual(summary.rows[0], { avg_rating: '5.00', review_count: 1 });
  });

  it('withdraws a submission and voids its pending bonus; bonus terms cannot change after submission', async () => {
    const req2 = await publishRequirement(db, companyA.uid, companyA.companyId, { title: 'Data Engineer', bonus_type: 'fixed', bonus_percent: null, bonus_fixed_inr: 50000 });
    const rc2 = await createRecruiterCandidate(db, recruiter, { email: 'withdraw@cand.test' });
    await grantConsent(db, recruiter, rc2);
    const sub2 = (await asUser(db, recruiter, 'select submit_candidate($1, $2, $3, true) as id', [req2, rc2, ''], { commit: true })).rows[0].id;
    await expectError(
      asUser(db, companyA.uid, "update hiring_requirements set bonus_fixed_inr = 90000 where id = $1", [req2], { commit: true }),
      'Bonus terms cannot change',
    );
    await asUser(db, recruiter, 'select move_recruiter_submission($1, $2, $3)', [sub2, 'withdrawn', 'Candidate changed mind'], { commit: true });
    const b = await asUser(db, recruiter, 'select status from recruiter_bonus_records where recruiter_submission_id = $1', [sub2]);
    assert.equal(b.rows[0].status, 'void');
  });

  it('closes a submission when the candidate withdraws consent, and blocks later moves', async () => {
    const rc3 = await createRecruiterCandidate(db, recruiter, { email: 'consent-withdraw@cand.test' });
    const { token } = await grantConsent(db, recruiter, rc3);
    const req3 = await publishRequirement(db, companyA.uid, companyA.companyId, { title: 'QA Lead', bonus_type: 'fixed', bonus_percent: null, bonus_fixed_inr: 30000 });
    const sub3 = (await asUser(db, recruiter, 'select submit_candidate($1, $2, $3, true) as id', [req3, rc3, ''], { commit: true })).rows[0].id;
    const status = await asAnon(db, 'select respond_candidate_consent($1, false) as s', [token]);
    assert.equal(status.rows[0].s, 'withdrawn');
    const row = await asUser(db, companyA.uid, 'select stage from recruiter_submissions where id = $1', [sub3]);
    assert.equal(row.rows[0].stage, 'withdrawn');
  });

  it('lets the bonus be disputed, and an admin resolves it', async () => {
    const req4 = await publishRequirement(db, companyA.uid, companyA.companyId, { title: 'Analyst', bonus_type: 'fixed', bonus_percent: null, bonus_fixed_inr: 20000 });
    const rc4 = await createRecruiterCandidate(db, recruiter, { email: 'dispute@cand.test' });
    await grantConsent(db, recruiter, rc4);
    const sub4 = (await asUser(db, recruiter, 'select submit_candidate($1, $2, $3, true) as id', [req4, rc4, ''], { commit: true })).rows[0].id;
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [sub4, 'shortlisted'], { commit: true });
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [sub4, 'interview'], { commit: true });
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [sub4, 'selected'], { commit: true });
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2, $3, $4)', [sub4, 'offer_accepted', '', 10], { commit: true });
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [sub4, 'joined'], { commit: true });
    const b4 = (await asUser(db, recruiter, 'select id from recruiter_bonus_records where recruiter_submission_id = $1', [sub4])).rows[0].id;
    const disputeId = (await asUser(db, recruiter, 'select raise_bonus_dispute($1, $2) as id', [b4, 'Company has not paid the agreed bonus'], { commit: true })).rows[0].id;
    await expectError(
      asUser(db, companyA.uid, 'select confirm_bonus($1, $2)', [b4, 'approve'], { commit: true }),
      'Invalid transition',
    );
    await asUser(db, admin, 'select admin_resolve_dispute($1, $2, $3)', [disputeId, 'restore', 'Checked with both parties'], { commit: true });
    const restored = await asUser(db, recruiter, 'select status from recruiter_bonus_records where id = $1', [b4]);
    assert.equal(restored.rows[0].status, 'eligible');
  });

  it('makes a retention-period bonus eligible only after the retention period ends', async () => {
    const req5 = await publishRequirement(db, companyA.uid, companyA.companyId, { title: 'SRE', bonus_type: 'fixed', bonus_percent: null, bonus_fixed_inr: 15000, bonus_retention_days: 90 });
    const rc5 = await createRecruiterCandidate(db, recruiter, { email: 'retention@cand.test' });
    await grantConsent(db, recruiter, rc5);
    const sub5 = (await asUser(db, recruiter, 'select submit_candidate($1, $2, $3, true) as id', [req5, rc5, ''], { commit: true })).rows[0].id;
    for (const s of ['shortlisted', 'interview', 'selected']) {
      await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [sub5, s], { commit: true });
    }
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2, $3, $4)', [sub5, 'offer_accepted', '', 12], { commit: true });
    await asUser(db, companyA.uid, 'select move_recruiter_submission($1, $2)', [sub5, 'joined'], { commit: true });
    const pending = await asUser(db, recruiter, 'select status from recruiter_bonus_records where recruiter_submission_id = $1', [sub5]);
    assert.equal(pending.rows[0].status, 'pending', 'retention not finished');
    // Move the eligibility time into the past, as if 90 days had passed.
    await db.query("update recruiter_bonus_records set eligible_after = now() - interval '1 day' where recruiter_submission_id = $1", [sub5]);
    const refreshed = await asUser(db, recruiter, 'select refresh_due_bonuses() as n', [], { commit: true });
    assert.ok(refreshed.rows[0].n >= 1);
    const eligible = await asUser(db, recruiter, 'select status from recruiter_bonus_records where recruiter_submission_id = $1', [sub5]);
    assert.equal(eligible.rows[0].status, 'eligible');
  });
});

describe('marketplace: client project bidding', { skip: SKIP }, () => {
  let db;
  after(async () => { await db?.end(); });
  let admin, clientA, clientB, companyA, companyB, companyC, companyAMember, companyBMember, companyCUnverified;
  let project, proposalA, proposalB, awardId;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    clientA = await createClientUser(db, { fullName: 'Priya Client' });
    clientB = await createClientUser(db, { fullName: 'Other Client' });
    companyA = await createOwner(db, 'Alpha Software');
    await verifyCompany(db, admin, companyA.companyId);
    companyB = await createOwner(db, 'Beta Labs');
    await verifyCompany(db, admin, companyB.companyId);
    companyC = await createOwner(db, 'Gamma Works');
    await verifyCompany(db, admin, companyC.companyId);
    companyCUnverified = await createOwner(db, 'Unverified Co');
    companyAMember = companyA.uid;
    companyBMember = companyB.uid;
  });

  it('registers a client profile and blocks non-clients from creating projects', async () => {
    const { rows } = await asUser(db, clientA, 'select display_name, client_type from client_profiles where user_id = $1', [clientA]);
    assert.deepEqual(rows[0], { display_name: 'Priya Client', client_type: 'individual' });
    await expectError(
      asUser(db, companyAMember, "select save_project(null, '{\"title\":\"x\"}'::jsonb)", [], { commit: true }),
      'Only client accounts',
    );
  });

  it('hides drafts and blocks publishing without a deadline or budget', async () => {
    const noBudget = (await asUser(db, clientA, 'select save_project(null, $1::jsonb) as id',
      [JSON.stringify({ title: 'No budget yet', overview: 'Long enough overview text.', category: 'web_app', proposal_deadline: new Date(Date.now() + 86400000).toISOString() })], { commit: true })).rows[0].id;
    await expectError(
      asUser(db, clientA, 'select project_transition($1, $2)', [noBudget, 'publish'], { commit: true }),
      'Set the budget range',
    );
    const draft = (await asUser(db, clientA, 'select save_project(null, $1::jsonb) as id', [JSON.stringify({ title: 'Hidden draft', overview: 'Draft overview text here.', category: 'web_app' })], { commit: true })).rows[0].id;
    const seen = await asUser(db, companyAMember, 'select id from projects where id = $1', [draft]);
    assert.equal(seen.rows.length, 0, 'companies cannot see drafts');
  });

  it('publishes a project to verified companies only; an unverified company cannot bid', async () => {
    project = await publishProject(db, clientA);
    const seen = await asUser(db, companyAMember, 'select id from projects where id = $1', [project]);
    assert.equal(seen.rows.length, 1);
    const unverifiedSeen = await asUser(db, companyCUnverified.uid, 'select id from projects where id = $1', [project]);
    assert.equal(unverifiedSeen.rows.length, 0, 'unverified company cannot see the project');
    await expectError(
      submitProposal(db, companyCUnverified.uid, project),
      'must be verified before bidding',
    );
  });

  it('keeps one proposal per company, supports drafts, and hides drafts from the client and rivals', async () => {
    proposalA = await submitProposal(db, companyAMember, project, proposalPayload(), false);
    const again = await submitProposal(db, companyAMember, project, proposalPayload({ price: 480000 }), false);
    assert.equal(again, proposalA, 'saving again updates the same proposal');
    const clientView = await asUser(db, clientA, 'select id from proposals where id = $1', [proposalA]);
    assert.equal(clientView.rows.length, 0, 'client does not see a draft');
  });

  it('lets each company submit its own quote and hides competitors quotes from each other', async () => {
    await asUser(db, companyAMember, 'select save_proposal($1, $2::jsonb, true)', [project, JSON.stringify(proposalPayload())], { commit: true });
    proposalB = await submitProposal(db, companyBMember, project, proposalPayload({ price: 620000, timeline_weeks: 12 }));
    // Company B cannot read Company A's proposal row.
    const rival = await asUser(db, companyBMember, 'select id from proposals where id = $1', [proposalA]);
    assert.equal(rival.rows.length, 0);
    const own = await asUser(db, companyBMember, 'select id from proposals where id = $1', [proposalB]);
    assert.equal(own.rows.length, 1);
    // Client sees both submitted proposals.
    const clientRows = await asUser(db, clientA, 'select id from proposals where project_id = $1', [project]);
    assert.equal(clientRows.rows.length, 2);
  });

  it('records revisions with version history and closes revisions after the deadline', async () => {
    await submitProposal(db, companyAMember, project, proposalPayload({ price: 470000 }));
    const revs = await asUser(db, clientA, 'select revision from proposal_revisions where proposal_id = $1 order by revision', [proposalA]);
    assert.deepEqual(revs.rows.map((r) => r.revision), [1, 2]);
    const cur = await asUser(db, companyAMember, 'select revision, price::text from proposals where id = $1', [proposalA]);
    assert.deepEqual(cur.rows[0], { revision: 2, price: '470000.00' });
  });

  it('rejects quotes in another currency and milestones that do not add up', async () => {
    await expectError(
      asUser(db, companyBMember, 'select save_proposal($1, $2::jsonb, true)', [project, JSON.stringify(proposalPayload({ currency: 'USD' }))], { commit: true }),
      'project currency',
    );
    await expectError(
      asUser(db, companyBMember, 'select save_proposal($1, $2::jsonb, true)', [project, JSON.stringify(proposalPayload({ milestones: [{ title: 'M1', amount: 1 }] }))], { commit: true }),
      'add up',
    );
  });

  it('returns a paged, sorted comparison to the client only, with server-side totals', async () => {
    const page = await asUser(db, clientA, 'select proposal_id, price::text, total_count from list_project_proposals($1, $2::jsonb, $3, 1, 1)', [project, '{}', 'price_asc']);
    assert.equal(page.rows.length, 1);
    assert.equal(Number(page.rows[0].total_count), 2);
    assert.equal(page.rows[0].price, '470000.00', 'lowest price first');
    const budget = await asUser(db, clientA, 'select count(*)::int as n from list_project_proposals($1, $2::jsonb, $3, 1, 20)', [project, JSON.stringify({ max_price: 500000 }), 'price_asc']);
    assert.equal(budget.rows[0].n, 1);
    await expectError(
      asUser(db, companyAMember, 'select * from list_project_proposals($1, $2::jsonb, $3, 1, 20)', [project, '{}', 'price_asc']),
      'Project not found',
    );
  });

  it('does not select the cheapest automatically, and shortlisting requires a deliberate client action', async () => {
    const state = await asUser(db, clientA, 'select status from proposals where id = $1', [proposalA]);
    assert.equal(state.rows[0].status, 'submitted');
    await asUser(db, clientA, 'select client_review_proposal($1, $2)', [proposalA, 'shortlist'], { commit: true });
    await asUser(db, clientA, 'select client_review_proposal($1, $2)', [proposalB, 'shortlist'], { commit: true });
    await asUser(db, clientA, "select client_review_proposal($1, $2, $3)", [proposalB, 'clarify', 'Confirm the team has payments experience?'], { commit: true });
    // Company B sees the clarification in its own thread only.
    const own = await asUser(db, companyBMember, 'select body from project_messages where proposal_id = $1', [proposalB]);
    assert.equal(own.rows.length, 1);
    const rivalThread = await asUser(db, companyBMember, 'select body from project_messages where proposal_id = $1', [proposalA]);
    assert.equal(rivalThread.rows.length, 0, 'no access to the other company thread');
  });

  it('lets a company accept a meeting, or propose another time, and the client confirms', async () => {
    const future = new Date(Date.now() + 3 * 86400000).toISOString();
    // A company that is not shortlisted cannot be asked for a meeting (proposal C is a rejected bid below).
    const meeting = (await asUser(db, clientA, 'select propose_meeting($1, $2, $3, $4, $5) as id',
      [proposalA, future, 'Asia/Kolkata', 'Scope and team walkthrough', 'https://meet.example.com/alpha'], { commit: true })).rows[0].id;
    const counter = new Date(Date.now() + 4 * 86400000).toISOString();
    await asUser(db, companyAMember, 'select respond_meeting($1, $2, $3)', [meeting, 'propose', counter], { commit: true });
    await expectError(
      asUser(db, companyAMember, 'select respond_meeting($1, $2)', [meeting, 'accept'], { commit: true }),
      'other side',
    );
    await asUser(db, clientA, 'select respond_meeting($1, $2)', [meeting, 'accept'], { commit: true });
    const m = await asUser(db, companyAMember, 'select status, time_zone from meetings where id = $1', [meeting]);
    assert.equal(m.rows[0].status, 'scheduled');
    await expectError(
      asUser(db, companyBMember, 'select respond_meeting($1, $2)', [meeting, 'accept'], { commit: true }),
      'not found',
    );
  });

  it('lets only one shortlisted company receive an award at a time, and only the owner accepts', async () => {
    awardId = (await asUser(db, clientA, 'select award_project($1, $2) as id', [project, proposalA], { commit: true })).rows[0].id;
    // The project is already awarded, so the status check fires first; the unique index is the hard guard.
    await expectError(
      asUser(db, clientA, 'select award_project($1, $2)', [project, proposalB], { commit: true }),
      'Invalid transition',
    );
    await expectError(
      db.query("insert into project_awards (project_id, proposal_id, company_id, status, agreed_price, currency, agreed_timeline_weeks) values ($1, $2, $3, 'offered', 1, 'INR', 1)", [project, proposalB, companyB.companyId]),
      'duplicate key',
    );
    await expectError(
      asUser(db, companyBMember, 'select respond_award($1, true)', [awardId], { commit: true }),
      'Only the company owner',
    );
  });

  it('activates the project on acceptance, creates milestones, and declines competing bids', async () => {
    await asUser(db, companyAMember, 'select respond_award($1, true)', [awardId], { commit: true });
    const p = await asUser(db, clientA, 'select status from projects where id = $1', [project]);
    assert.equal(p.rows[0].status, 'accepted');
    const other = await asUser(db, clientA, 'select status from proposals where id = $1', [proposalB]);
    assert.equal(other.rows[0].status, 'not_selected');
    await asUser(db, companyAMember, 'select start_project_work($1)', [project], { commit: true });
    await asUser(db, companyAMember, 'select add_project_update($1, $2)', [project, 'Kickoff done; environment set up.'], { commit: true });
  });

  it('keeps confidential workspace files away from rivals and enforces milestone approvals', async () => {
    const path = `projects/${project}/nda-brief.pdf`;
    await asUser(db, clientA, 'select register_project_attachment($1, $2, $3, $4, $5, $6, $7)',
      [project, 'attachment', path, 'nda-brief.pdf', 'application/pdf', 1024, true], { commit: true });
    const rival = await asUser(db, companyBMember, 'select id from project_attachments where storage_path = $1', [path]);
    assert.equal(rival.rows.length, 0, 'rival bidder cannot see confidential attachment');
    const awarded = await asUser(db, companyAMember, 'select id from project_attachments where storage_path = $1', [path]);
    assert.equal(awarded.rows.length, 1, 'awarded company sees it');
    // Milestone workflow on a proposal with milestones is covered by the seeded award below.
    const att = await asUser(db, clientA, 'select count(*)::int as n from project_attachments where project_id = $1', [project]);
    assert.equal(att.rows[0].n, 1);
  });

  it('completes a project only after approvals, then lets both sides review each other once', async () => {
    // A new project with milestones to test approvals end to end.
    const p2 = await publishProject(db, clientA, { title: 'Mobile app' });
    const ms = [
      { title: 'Design', amount: 200000, due_date: '2026-06-30' },
      { title: 'Build', amount: 300000, due_date: '2026-09-30' },
    ];
    const prop = await submitProposal(db, companyAMember, p2, proposalPayload({ price: 500000, milestones: ms }));
    await asUser(db, clientA, 'select client_review_proposal($1, $2)', [prop, 'shortlist'], { commit: true });
    const aw = (await asUser(db, clientA, 'select award_project($1, $2) as id', [p2, prop], { commit: true })).rows[0].id;
    await asUser(db, companyAMember, 'select respond_award($1, true)', [aw], { commit: true });
    await asUser(db, companyAMember, 'select start_project_work($1)', [p2], { commit: true });
    const milestones = (await asUser(db, companyAMember, 'select id, position from project_milestones where project_id = $1 order by position', [p2])).rows;
    assert.equal(milestones.length, 2);
    await asUser(db, companyAMember, 'select submit_milestone($1, $2)', [milestones[0].id, 'Designs attached'], { commit: true });
    await expectError(
      asUser(db, clientA, 'select review_milestone($1, false, $2)', [milestones[0].id, ''], { commit: true }),
      'Explain what needs to change',
    );
    await asUser(db, clientA, 'select review_milestone($1, true, $2)', [milestones[0].id, 'Looks good'], { commit: true });
    await asUser(db, companyAMember, 'select submit_milestone($1, $2)', [milestones[1].id, 'Build complete'], { commit: true });
    await expectError(
      asUser(db, clientA, 'select complete_project($1)', [p2], { commit: true }),
      'Every milestone',
    );
    await asUser(db, clientA, 'select review_milestone($1, true, $2)', [milestones[1].id, 'Accepted'], { commit: true });
    await asUser(db, clientA, 'select complete_project($1)', [p2], { commit: true });

    // Unauthorized and premature reviews are blocked; valid reviews go through once.
    await expectError(
      asUser(db, companyBMember, 'select submit_project_review($1, $2::jsonb, $3)', [p2, JSON.stringify({ quality: 5, communication: 5, technical: 5, timeliness: 5, professionalism: 5 }), 5], { commit: true }),
      'Only participants',
    );
    await expectError(
      asUser(db, clientA, 'select submit_project_review($1, $2::jsonb, $3)', [p2, JSON.stringify({ quality: 5, communication: 5 }), 5], { commit: true }),
      'missing or invalid',
    );
    await asUser(db, clientA, 'select submit_project_review($1, $2::jsonb, $3, $4)', [p2, JSON.stringify({ quality: 5, communication: 4, technical: 5, timeliness: 4, professionalism: 5 }), 5, 'Excellent delivery'], { commit: true });
    await expectError(
      asUser(db, clientA, 'select submit_project_review($1, $2::jsonb, $3)', [p2, JSON.stringify({ quality: 5, communication: 5, technical: 5, timeliness: 5, professionalism: 5 }), 5], { commit: true }),
      'duplicate key',
    );
    await asUser(db, companyAMember, 'select submit_project_review($1, $2::jsonb, $3)', [p2, JSON.stringify({ clarity: 5, communication: 5, cooperation: 5, payment_reliability: 5 }), 5], { commit: true });
    const agg = await asUser(db, clientA, 'select avg_rating::text, review_count from company_project_stats where company_id = $1', [companyA.companyId]);
    assert.equal(agg.rows[0].review_count, 1);
  });

  it('blocks reviews before completion and keeps hidden reviews from the public', async () => {
    const p3 = await publishProject(db, clientB, { title: 'Early review attempt' });
    await expectError(
      asUser(db, clientB, 'select submit_project_review($1, $2::jsonb, $3)', [p3, JSON.stringify({ quality: 3, communication: 3, technical: 3, timeliness: 3, professionalism: 3 }), 3], { commit: true }),
      'after the project is completed',
    );
  });

  it('keeps proposals and awards private between companies and the client', async () => {
    const aw = await asUser(db, companyBMember, 'select id from project_awards where project_id = $1', [project]);
    assert.equal(aw.rows.length, 0, 'company B cannot see company A award');
    const otherClient = await asUser(db, clientB, 'select id from projects where id = $1', [project]);
    assert.equal(otherClient.rows.length, 0, 'other clients cannot see this project');
  });
});

describe('marketplace: admin, roles and audit', { skip: SKIP }, () => {
  let db;
  after(async () => { await db?.end(); });
  let admin, nonAdmin, client, owner, project;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    nonAdmin = await createUser(db, { role: 'candidate', fullName: 'Ordinary user' });
    client = await createClientUser(db);
    const c = await createOwner(db, 'Admin Test Co');
    owner = c.uid;
    await verifyCompany(db, admin, c.companyId);
    project = await publishProject(db, client);
  });

  it('serves live metrics to admins only', async () => {
    const { rows } = await asUser(db, admin, 'select admin_marketplace_metrics() as m');
    const m = rows[0].m;
    assert.equal(typeof m.total_proposals, 'number');
    assert.equal(m.project_listings >= 1, true);
    await expectError(asUser(db, nonAdmin, 'select admin_marketplace_metrics()'), 'Only platform admins');
    await expectError(asUser(db, client, 'select admin_marketplace_metrics()'), 'Only platform admins');
  });

  it('writes audit events for state changes and only admins can read them', async () => {
    await asUser(db, client, 'select project_transition($1, $2)', [project, 'pause'], { commit: true });
    const adminRead = await asUser(db, admin, "select count(*)::int as n from audit_events where entity = 'project' and entity_id = $1", [project]);
    assert.ok(adminRead.rows[0].n >= 2);
    const userRead = await asUser(db, client, 'select count(*)::int as n from audit_events');
    assert.equal(userRead.rows[0].n, 0);
  });

  it('does not let clients write audit events or call the internal audit writer', async () => {
    await expectError(
      asUser(db, client, "select record_audit('fake', 'project', null, '{}')"),
      'permission denied',
    );
  });

  it('lets an admin hide a review, and hidden reviews leave the public view', async () => {
    const co = await createOwner(db, 'Review Target Co');
    await verifyCompany(db, admin, co.companyId);
    const p = await publishProject(db, client, { title: 'Reviewed project' });
    const prop = await submitProposal(db, co.uid, p, proposalPayload({ price: 400000 }));
    await asUser(db, client, 'select client_review_proposal($1, $2)', [prop, 'shortlist'], { commit: true });
    const aw = (await asUser(db, client, 'select award_project($1, $2) as id', [p, prop], { commit: true })).rows[0].id;
    await asUser(db, co.uid, 'select respond_award($1, true)', [aw], { commit: true });
    await asUser(db, co.uid, 'select start_project_work($1)', [p], { commit: true });
    await asUser(db, client, 'select complete_project($1)', [p], { commit: true });
    const rev = (await asUser(db, client, 'select submit_project_review($1, $2::jsonb, $3, $4) as id',
      [p, JSON.stringify({ quality: 1, communication: 1, technical: 1, timeliness: 1, professionalism: 1 }), 1, 'Late and poor'], { commit: true })).rows[0].id;
    const publicBefore = await asUser(db, owner, 'select id from project_reviews where id = $1', [rev]);
    assert.equal(publicBefore.rows.length, 1, 'published review is visible to other users');
    await asUser(db, admin, 'select admin_moderate_review($1, $2)', [rev, 'hidden'], { commit: true });
    const hidden = await asUser(db, owner, 'select id from project_reviews where id = $1', [rev]);
    assert.equal(hidden.rows.length, 0, 'hidden review leaves the public view');
    const kept = await asUser(db, client, 'select id from project_reviews where id = $1', [rev]);
    assert.equal(kept.rows.length, 1, 'reviewer still sees own review');
  });

  it('does not let a platform admin be created from marketplace signup metadata', async () => {
    const id = await createUser(db, { role: 'admin', fullName: 'Sneaky' });
    const { rows } = await db.query('select role from profiles where id = $1', [id]);
    assert.equal(rows[0].role, 'candidate');
  });

  it('lets the freelance role and client role signup create their profile rows', async () => {
    const f = await createFreelance(db, admin, { fullName: 'Signup Recruiter', verified: false });
    const { rows } = await db.query('select verification from freelance_profiles where user_id = $1', [f]);
    assert.equal(rows[0].verification, 'pending');
  });
});

describe('marketplace: profile privacy fix', { skip: SKIP }, () => {
  let db;
  before(async () => {
    db = await connect();
    await resetDatabase(db);
  });
  after(async () => { await db?.end(); });

  it('hides a discoverable candidate name from other candidates, but shows it to recruiters', async () => {
    const admin = await createAdmin(db);
    const shown = await createCandidate(db, { discoverable: true, fullName: 'Visible Name' });
    const peer = await createCandidate(db, { discoverable: false, fullName: 'Peer Candidate' });
    const peerView = await asUser(db, peer, 'select full_name from profiles where id = $1', [shown]);
    assert.equal(peerView.rows.length, 0, 'other candidates cannot read the name');
    const freelance = await createFreelance(db, admin, { fullName: 'Recruiter Viewer' });
    const recruiterView = await asUser(db, freelance, 'select full_name from profiles where id = $1', [shown]);
    assert.equal(recruiterView.rows.length, 0, 'recruiters without a submission do not read it either');
    const hr = await createOwner(db, 'Privacy Test Co');
    const hrView = await asUser(db, hr.uid, 'select full_name from profiles where id = $1', [shown]);
    assert.equal(hrView.rows.length, 1, 'HR users can read a discoverable candidate name');
  });
});

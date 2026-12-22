import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SKIP,
  applyTo,
  asUser,
  connect,
  createAdmin,
  createCandidate,
  createOpening,
  createOwner,
  createUser,
  expectError,
  inviteCodeOf,
  move,
  nominate,
  resetDatabase,
  verifyCompany,
} from './helpers.mjs';

// Walks a fresh submission from 'submitted' to `stage` using recruiter moves.
async function submissionAt(db, hrUid, openingId, stage) {
  const cand = await createCandidate(db, { discoverable: true });
  const sub = await applyTo(db, cand, openingId);
  const path = { submitted: [], screening: ['screening'], interview: ['screening', 'interview'],
    selected: ['screening', 'interview', 'selected'] }[stage];
  for (const to of path) await move(db, hrUid, sub, to);
  return { sub, cand };
}

async function stageOf(db, sub) {
  const { rows } = await db.query('select stage from submissions where id = $1', [sub]);
  return rows[0].stage;
}

describe('nominate, apply, match score', { skip: SKIP }, () => {
  let db;
  let admin;
  let a;
  let b;
  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    a = await createOwner(db, 'Nominate Co');
    b = await createOwner(db, 'Rival Co');
    await verifyCompany(db, admin, a.companyId);
    await verifyCompany(db, admin, b.companyId);
  });
  after(async () => {
    await db?.end();
  });

  it('computes match score as the share of opening skills present (normalized)', async () => {
    const { rows } = await db.query(
      `select skill_match_pct(array['node'], array['node', 'postgres']) as half,
              skill_match_pct(array['node', 'postgres', 'go'], array['Node', ' postgres ']) as full,
              skill_match_pct(array['go'], array[]::text[]) as no_skills,
              skill_match_pct(array[]::text[], array['node']) as none_matched`,
    );
    assert.deepEqual(rows[0], { half: 50, full: 100, no_skills: null, none_matched: 0 });
  });

  it('nominates a discoverable candidate with referrer, source, score and a note event', async () => {
    const opening = await createOpening(db, a.uid, a.companyId, { skills: ['node', 'postgres'] });
    const cand = await createCandidate(db, { discoverable: true, skills: ['Node', ' postgres ', 'react'] });
    const sub = await nominate(db, a.uid, opening, cand, 'Strong referral');

    const { rows } = await db.query(
      'select source, referrer_id, stage, match_score, note, created_by from submissions where id = $1',
      [sub],
    );
    assert.deepEqual(rows[0], {
      source: 'nominated', referrer_id: a.uid, stage: 'submitted', match_score: 100, note: '', created_by: a.uid,
    });
    const { rows: ev } = await db.query(
      'select kind, body from submission_events where submission_id = $1 order by id',
      [sub],
    );
    assert.deepEqual(ev, [{ kind: 'created', body: null }, { kind: 'note', body: 'Strong referral' }]);
  });

  it('rejects nomination of a non-discoverable candidate', async () => {
    const opening = await createOpening(db, a.uid, a.companyId);
    const shy = await createCandidate(db, { discoverable: false });
    await expectError(nominate(db, a.uid, opening, shy), 'Candidate is not open to discovery');
  });

  it('rejects nomination by a recruiter of another company', async () => {
    const opening = await createOpening(db, a.uid, a.companyId);
    const cand = await createCandidate(db, { discoverable: true });
    await expectError(
      asUser(db, b.uid, 'select nominate_candidate($1, $2, $3)', [opening, cand, '']),
      'Only recruiters of this company can nominate candidates',
    );
  });

  it('rejects a duplicate nomination', async () => {
    const opening = await createOpening(db, a.uid, a.companyId);
    const cand = await createCandidate(db, { discoverable: true });
    await nominate(db, a.uid, opening, cand);
    await expectError(nominate(db, a.uid, opening, cand), 'already submitted to this opening');
  });

  it('applies to an open opening, records created event and match score', async () => {
    const opening = await createOpening(db, a.uid, a.companyId, { skills: ['node', 'postgres'] });
    const cand = await createCandidate(db, { skills: ['node'] });
    const sub = await applyTo(db, cand, opening, 'Keen to join');

    const { rows } = await db.query(
      'select source, referrer_id, stage, match_score, note from submissions where id = $1',
      [sub],
    );
    assert.deepEqual(rows[0], {
      source: 'applied', referrer_id: null, stage: 'submitted', match_score: 50, note: 'Keen to join',
    });
    const { rows: ev } = await db.query('select kind, actor_id from submission_events where submission_id = $1', [sub]);
    assert.deepEqual(ev, [{ kind: 'created', actor_id: cand }]);
  });

  it('rejects a duplicate application', async () => {
    const opening = await createOpening(db, a.uid, a.companyId);
    const cand = await createCandidate(db);
    await applyTo(db, cand, opening);
    await expectError(applyTo(db, cand, opening), 'already submitted to this opening');
  });

  it('rejects applications to closed openings and from recruiters', async () => {
    const closed = await createOpening(db, a.uid, a.companyId, { status: 'draft' });
    await asUser(db, a.uid, "update job_openings set status = 'closed' where id = $1", [closed], { commit: true });
    const cand = await createCandidate(db);
    await expectError(applyTo(db, cand, closed), 'This opening is not accepting applications');

    const open = await createOpening(db, a.uid, a.companyId);
    await expectError(applyTo(db, a.uid, open), 'Only candidates can apply to openings');
  });

  it('rejects nomination for an opening that is not open', async () => {
    const paused = await createOpening(db, a.uid, a.companyId, { status: 'draft' });
    await asUser(db, a.uid, "update job_openings set status = 'paused' where id = $1", [paused], { commit: true });
    const cand = await createCandidate(db, { discoverable: true });
    await expectError(nominate(db, a.uid, paused, cand), 'Candidates can only be nominated for open openings');
  });
});

describe('move_submission transitions and side effects', { skip: SKIP }, () => {
  let db;
  let admin;
  let a;
  let b;
  let opening;
  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    a = await createOwner(db, 'Pipeline Co');
    b = await createOwner(db, 'Pipeline Rival');
    await verifyCompany(db, admin, a.companyId);
    await verifyCompany(db, admin, b.companyId);
    opening = await createOpening(db, a.uid, a.companyId);
  });
  after(async () => {
    await db?.end();
  });

  // Every allowed row of the section 5 table, with the actor that may perform it.
  const ALLOWED = [
    ['submitted', 'screening', 'recruiter'],
    ['submitted', 'rejected', 'recruiter'],
    ['submitted', 'withdrawn', 'candidate'],
    ['submitted', 'withdrawn', 'recruiter'],
    ['screening', 'interview', 'recruiter'],
    ['screening', 'rejected', 'recruiter'],
    ['screening', 'withdrawn', 'candidate'],
    ['interview', 'selected', 'recruiter'],
    ['interview', 'rejected', 'recruiter'],
    ['interview', 'withdrawn', 'candidate'],
    ['selected', 'joined', 'recruiter'],
    ['selected', 'rejected', 'recruiter'],
    ['selected', 'withdrawn', 'candidate'],
  ];

  for (const [from, to, actor] of ALLOWED) {
    it(`allows ${from} -> ${to} by ${actor}`, async () => {
      const { sub, cand } = await submissionAt(db, a.uid, opening, from);
      const uid = actor === 'candidate' ? cand : a.uid;
      await move(db, uid, sub, to, 'note');
      assert.equal(await stageOf(db, sub), to);
    });
  }

  it('rejects disallowed transitions with readable messages', async () => {
    const sub1 = (await submissionAt(db, a.uid, opening, 'submitted')).sub;
    await expectError(
      asUser(db, a.uid, 'select move_submission($1, $2)', [sub1, 'joined']),
      'Invalid transition: submitted → joined',
    );

    const sub2 = (await submissionAt(db, a.uid, opening, 'selected')).sub;
    await expectError(
      asUser(db, a.uid, 'select move_submission($1, $2)', [sub2, 'screening']),
      'Invalid transition: selected → screening',
    );

    const sub3 = (await submissionAt(db, a.uid, opening, 'submitted')).sub;
    await move(db, a.uid, sub3, 'rejected');
    await expectError(
      asUser(db, a.uid, 'select move_submission($1, $2)', [sub3, 'screening']),
      'Invalid transition: rejected → screening',
    );
  });

  it('keeps stage moves to the right actor', async () => {
    const { sub, cand } = await submissionAt(db, a.uid, opening, 'submitted');
    await expectError(
      asUser(db, cand, 'select move_submission($1, $2)', [sub, 'screening']),
      'Only recruiters can move this submission from submitted to screening',
    );
    await expectError(
      asUser(db, cand, 'select move_submission($1, $2)', [sub, 'rejected']),
      'Only recruiters can move this submission from submitted to rejected',
    );

    const { sub: s2 } = await submissionAt(db, a.uid, opening, 'screening');
    await expectError(
      asUser(db, a.uid, 'select move_submission($1, $2)', [s2, 'withdrawn']),
      'Only the candidate can move this submission from screening to withdrawn',
    );
  });

  it("blocks another company's recruiter and other candidates", async () => {
    const { sub, cand } = await submissionAt(db, a.uid, opening, 'submitted');
    await expectError(
      asUser(db, b.uid, 'select move_submission($1, $2)', [sub, 'screening']),
      'Not allowed to move this submission',
    );
    const stranger = await createCandidate(db);
    await expectError(
      asUser(db, stranger, 'select move_submission($1, $2)', [sub, 'withdrawn']),
      'Not allowed to move this submission',
    );
    assert.equal(await stageOf(db, sub), 'submitted');
    assert.ok(cand);
  });

  it('creates no onboarding case or incentive for a company without template and applied source', async () => {
    const { sub } = await submissionAt(db, a.uid, opening, 'selected');
    const { rows } = await db.query(
      `select c.status, c.template_id,
              (select count(*) from onboarding_items i where i.case_id = c.id) as items,
              (select count(*) from incentives x where x.submission_id = $1) as incentives
         from onboarding_cases c where c.submission_id = $1`,
      [sub],
    );
    // No default template: zero items, so the case is complete immediately.
    assert.deepEqual(rows[0], { status: 'completed', template_id: null, items: '0', incentives: '0' });
  });
});

describe('selection side effects, incentives and onboarding gate', { skip: SKIP }, () => {
  let db;
  let admin;
  let a;
  let rec;
  let candidateWithTemplate;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    a = await createOwner(db, 'Bonus Co');
    await verifyCompany(db, admin, a.companyId);
    rec = await createUser(db, { role: 'hr', inviteCode: await inviteCodeOf(db, a.companyId) });

    // Default template: form (with due_days), document, acknowledgement, optional task.
    await asUser(
      db,
      a.uid,
      'select save_onboarding_template(null, $1, true, $2::jsonb)',
      [
        'Standard joining',
        JSON.stringify([
          {
            kind: 'form', title: 'Personal details', required: true, due_days: 3,
            fields: [
              { key: 'blood_group', label: 'Blood group', type: 'text', required: true },
              { key: 'consent', label: 'Consent', type: 'checkbox', required: true },
            ],
          },
          { kind: 'document', title: 'ID proof', required: true, fields: [] },
          { kind: 'acknowledgement', title: 'Policy', required: true, due_days: 5, fields: [] },
          { kind: 'task', title: 'Laptop setup', required: false, fields: [] },
        ]),
      ],
      { commit: true },
    );
  });
  after(async () => {
    await db?.end();
  });

  async function openingWithBonus(bonus) {
    return createOpening(db, a.uid, a.companyId, { referral_bonus_inr: bonus });
  }

  it('creates onboarding items with due dates and a pending incentive on selection', async () => {
    const opening = await openingWithBonus(5000);
    const cand = await createCandidate(db, { discoverable: true });
    const sub = await nominate(db, rec, opening, cand);
    for (const to of ['screening', 'interview', 'selected']) await move(db, a.uid, sub, to);

    const { rows: cases } = await db.query(
      `select c.id, c.status, c.template_id, c.candidate_id from onboarding_cases c where c.submission_id = $1`,
      [sub],
    );
    assert.equal(cases.length, 1);
    assert.equal(cases[0].status, 'active');
    assert.equal(cases[0].candidate_id, cand);
    candidateWithTemplate = { sub, caseId: cases[0].id, cand };

    const { rows: items } = await db.query(
      `select title, kind, required, due_on - current_date as due_in, status
         from onboarding_items where case_id = $1 order by position`,
      [cases[0].id],
    );
    assert.deepEqual(items, [
      { title: 'Personal details', kind: 'form', required: true, due_in: 3, status: 'pending' },
      { title: 'ID proof', kind: 'document', required: true, due_in: null, status: 'pending' },
      { title: 'Policy', kind: 'acknowledgement', required: true, due_in: 5, status: 'pending' },
      { title: 'Laptop setup', kind: 'task', required: false, due_in: null, status: 'pending' },
    ]);

    const { rows: inc } = await db.query(
      'select referrer_id, amount_inr, status from incentives where submission_id = $1',
      [sub],
    );
    assert.deepEqual(inc, [{ referrer_id: rec, amount_inr: 5000, status: 'pending' }]);

    const { rows: notes } = await db.query(
      'select user_id, title from notifications where user_id in ($1, $2) and title in ($3, $4) order by title',
      [cand, rec, 'You have been selected', 'Your nominee was selected'],
    );
    assert.deepEqual(notes.map((n) => n.title).sort(), ['You have been selected', 'Your nominee was selected']);
  });

  it('creates no incentive when bonus is 0 or the source is applied', async () => {
    const zero = await openingWithBonus(0);
    const nominee = await createCandidate(db, { discoverable: true });
    const subZero = await nominate(db, rec, zero, nominee);
    const applicant = await createCandidate(db);
    const open = await openingWithBonus(7000);
    const subApplied = await applyTo(db, applicant, open);
    for (const sub of [subZero, subApplied]) {
      for (const to of ['screening', 'interview', 'selected']) await move(db, a.uid, sub, to);
      const { rows } = await db.query('select count(*)::int as n from incentives where submission_id = $1', [sub]);
      assert.equal(rows[0].n, 0);
    }
  });

  it('blocks joining until onboarding is complete, then pays out to payable', async () => {
    const { sub, caseId, cand } = candidateWithTemplate;
    await expectError(
      move(db, a.uid, sub, 'joined'),
      'Onboarding must be completed before the candidate can join',
    );

    const { rows: items } = await db.query('select id, title from onboarding_items where case_id = $1', [caseId]);
    const id = Object.fromEntries(items.map((r) => [r.title, r.id]));
    const submit = (item, response) =>
      asUser(db, cand, 'select submit_onboarding_item($1, $2::jsonb)', [item, JSON.stringify(response)], { commit: true });
    await submit(id['Personal details'], { blood_group: 'O+', consent: true });
    await submit(id['ID proof'], { url: 'https://example.com/id.pdf' });
    await submit(id.Policy, { acknowledged: true });
    for (const title of ['Personal details', 'ID proof', 'Policy']) {
      await asUser(db, a.uid, 'select review_onboarding_item($1, true)', [id[title]], { commit: true });
    }

    const { rows: c } = await db.query('select status from onboarding_cases where id = $1', [caseId]);
    assert.equal(c[0].status, 'completed');

    await move(db, a.uid, sub, 'joined');
    const { rows: inc } = await db.query('select status from incentives where submission_id = $1', [sub]);
    assert.equal(inc[0].status, 'payable');
  });

  it('voids the incentive and cancels the case when a selected candidate is rejected', async () => {
    const opening = await openingWithBonus(4000);
    const cand = await createCandidate(db, { discoverable: true });
    const sub = await nominate(db, rec, opening, cand);
    for (const to of ['screening', 'interview', 'selected']) await move(db, a.uid, sub, to);
    await move(db, a.uid, sub, 'rejected', 'Offer declined internally');

    const { rows: inc } = await db.query('select status from incentives where submission_id = $1', [sub]);
    assert.equal(inc[0].status, 'void');
    const { rows: c } = await db.query('select status from onboarding_cases where submission_id = $1', [sub]);
    assert.equal(c[0].status, 'cancelled');
  });
});

describe('set_incentive_status and incentive visibility', { skip: SKIP }, () => {
  let db;
  let admin;
  let a;
  let rec;
  let rec2;
  let rival;
  let sub;
  let incentive;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    a = await createOwner(db, 'Ledger Co');
    await verifyCompany(db, admin, a.companyId);
    const code = await inviteCodeOf(db, a.companyId);
    rec = await createUser(db, { role: 'hr', inviteCode: code });
    rec2 = await createUser(db, { role: 'hr', inviteCode: code });
    const other = await createOwner(db, 'Ledger Rival');
    await verifyCompany(db, admin, other.companyId);
    rival = other.uid;

    const opening = await createOpening(db, a.uid, a.companyId, { referral_bonus_inr: 2500 });
    const cand = await createCandidate(db, { discoverable: true });
    sub = await nominate(db, rec, opening, cand);
    for (const to of ['screening', 'interview', 'selected', 'joined']) await move(db, a.uid, sub, to);
    const { rows } = await db.query('select id from incentives where submission_id = $1', [sub]);
    incentive = rows[0].id;
  });
  after(async () => {
    await db?.end();
  });

  it('lets only the company owner change incentive status', async () => {
    await expectError(
      asUser(db, rec, 'select set_incentive_status($1, $2)', [incentive, 'approved']),
      'Only the company owner can change incentive status',
    );
  });

  it('walks payable -> approved -> paid with a reference, and rejects paid without one', async () => {
    await expectError(
      asUser(db, a.uid, 'select set_incentive_status($1, $2)', [incentive, 'paid']),
      'Invalid transition: payable → paid',
    );
    await asUser(db, a.uid, 'select set_incentive_status($1, $2)', [incentive, 'approved'], { commit: true });
    await expectError(
      asUser(db, a.uid, 'select set_incentive_status($1, $2)', [incentive, 'paid']),
      'A payment reference is required',
    );
    await asUser(db, a.uid, 'select set_incentive_status($1, $2, $3)', [incentive, 'paid', 'UTR123456'], {
      commit: true,
    });
    const { rows } = await db.query(
      'select status, payment_reference, paid_at is not null as has_paid_at from incentives where id = $1',
      [incentive],
    );
    assert.deepEqual(rows[0], { status: 'paid', payment_reference: 'UTR123456', has_paid_at: true });
  });

  it('shows the incentive to the referrer and owner only', async () => {
    const referrer = await asUser(db, rec, 'select id from incentives where id = $1', [incentive]);
    assert.equal(referrer.rowCount, 1);
    const owner = await asUser(db, a.uid, 'select id from incentives where id = $1', [incentive]);
    assert.equal(owner.rowCount, 1);

    for (const uid of [rec2, rival]) {
      const res = await asUser(db, uid, 'select id from incentives where id = $1', [incentive]);
      assert.equal(res.rowCount, 0);
    }
  });

  it('voids a pending incentive from the owner', async () => {
    const opening = await createOpening(db, a.uid, a.companyId, { referral_bonus_inr: 900 });
    const cand = await createCandidate(db, { discoverable: true });
    const other = await nominate(db, rec, opening, cand);
    for (const to of ['screening', 'interview', 'selected']) await move(db, a.uid, other, to);
    const { rows } = await db.query('select id from incentives where submission_id = $1', [other]);
    assert.equal(rows.length, 1);
    await asUser(db, a.uid, 'select set_incentive_status($1, $2)', [rows[0].id, 'void'], { commit: true });
    const { rows: after1 } = await db.query('select status from incentives where id = $1', [rows[0].id]);
    assert.equal(after1[0].status, 'void');
  });
});

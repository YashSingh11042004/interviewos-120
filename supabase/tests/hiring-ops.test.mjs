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

const TEMPLATE_ITEMS = [
  {
    kind: 'form',
    title: 'Personal details',
    required: true,
    fields: [
      { key: 'blood_group', label: 'Blood group', type: 'text', required: true },
      { key: 'consent', label: 'Consent', type: 'checkbox', required: true },
      { key: 'nickname', label: 'Nickname', type: 'text', required: false },
    ],
  },
  { kind: 'document', title: 'ID proof', required: true, fields: [] },
  { kind: 'acknowledgement', title: 'Policy', required: true, fields: [] },
];

describe('interviews and the candidate view', { skip: SKIP }, () => {
  let db;
  let admin;
  let a;
  let b;
  let rec;
  let cand;
  let sub;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    a = await createOwner(db, 'Interview Co');
    b = await createOwner(db, 'Interview Rival');
    await verifyCompany(db, admin, a.companyId);
    await verifyCompany(db, admin, b.companyId);
    rec = await createUser(db, { role: 'hr', inviteCode: await inviteCodeOf(db, a.companyId) });
    const opening = await createOpening(db, a.uid, a.companyId, { title: 'Staff Engineer' });
    cand = await createCandidate(db);
    sub = await applyTo(db, cand, opening);
    await move(db, rec, sub, 'screening');
  });
  after(async () => {
    await db?.end();
  });

  it('lets company recruiters manage interviews, with ratings and feedback', async () => {
    const { rows } = await asUser(
      db,
      rec,
      `insert into interviews (submission_id, scheduled_at, mode, interviewer, meeting_url, created_by)
       values ($1, now() + interval '2 days', 'video', 'Asha', 'https://meet.example.com/abc', $2)
       returning id`,
      [sub, rec],
      { commit: true },
    );
    const interview = rows[0].id;
    await asUser(
      db,
      rec,
      "update interviews set rating = 4, recommendation = 'yes', feedback = 'Solid', status = 'completed' where id = $1",
      [interview],
      { commit: true },
    );
    const { rows: own } = await asUser(db, rec, 'select rating, recommendation, feedback from interviews where id = $1', [
      interview,
    ]);
    assert.deepEqual(own[0], { rating: 4, recommendation: 'yes', feedback: 'Solid' });
  });

  it("blocks other companies' recruiters and candidates from interview rows", async () => {
    await expectError(
      asUser(
        db,
        b.uid,
        "insert into interviews (submission_id, scheduled_at, mode) values ($1, now(), 'phone')",
        [sub],
      ),
      'row-level security',
    );
    const direct = await asUser(db, cand, 'select id from interviews where submission_id = $1', [sub]);
    assert.equal(direct.rowCount, 0);
    await expectError(
      asUser(db, cand, "insert into interviews (submission_id, scheduled_at, mode) values ($1, now(), 'phone')", [sub]),
      'row-level security',
    );
  });

  it('exposes only safe columns through my_interviews to the candidate', async () => {
    const { rows: cols } = await db.query(
      `select column_name from information_schema.columns
        where table_schema = 'public' and table_name = 'my_interviews' order by ordinal_position`,
    );
    assert.deepEqual(cols.map((c) => c.column_name), [
      'interview_id', 'opening_title', 'company_name', 'scheduled_at', 'mode', 'meeting_url', 'status',
    ]);

    const { rows } = await asUser(db, cand, 'select opening_title, company_name, mode, status from my_interviews');
    assert.deepEqual(rows, [
      { opening_title: 'Staff Engineer', company_name: 'Interview Co', mode: 'video', status: 'completed' },
    ]);

    await expectError(asUser(db, cand, 'select rating from my_interviews'), 'column "rating" does not exist');
    await expectError(asUser(db, cand, 'select interviewer from my_interviews'), 'column "interviewer" does not exist');

    const stranger = await createCandidate(db);
    const none = await asUser(db, stranger, 'select interview_id from my_interviews');
    assert.equal(none.rowCount, 0);
  });
});

describe('onboarding: validation, review and completion', { skip: SKIP }, () => {
  let db;
  let admin;
  let a;
  let rec;
  let cand;
  let other;
  let caseId;
  let items;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    a = await createOwner(db, 'Onboard Co');
    await verifyCompany(db, admin, a.companyId);
    rec = await createUser(db, { role: 'hr', inviteCode: await inviteCodeOf(db, a.companyId) });
    await asUser(db, a.uid, 'select save_onboarding_template(null, $1, true, $2::jsonb)', [
      'Joining kit', JSON.stringify(TEMPLATE_ITEMS),
    ], { commit: true });

    const opening = await createOpening(db, a.uid, a.companyId);
    cand = await createCandidate(db, { discoverable: true });
    other = await createCandidate(db);
    const sub = await nominate(db, rec, opening, cand);
    for (const to of ['screening', 'interview', 'selected']) await move(db, a.uid, sub, to);
    const { rows } = await db.query('select id from onboarding_cases where submission_id = $1', [sub]);
    caseId = rows[0].id;
    const { rows: its } = await db.query('select id, title from onboarding_items where case_id = $1', [caseId]);
    items = Object.fromEntries(its.map((r) => [r.title, r.id]));
  });
  after(async () => {
    await db?.end();
  });

  const submit = (uid, item, response) =>
    asUser(db, uid, 'select submit_onboarding_item($1, $2::jsonb)', [item, JSON.stringify(response)], { commit: true });

  it('rejects a form missing a required field, or an unchecked required checkbox', async () => {
    await expectError(submit(cand, items['Personal details'], { consent: true }), 'Missing required field: Blood group');
    await expectError(
      submit(cand, items['Personal details'], { blood_group: 'O+', consent: false }),
      'Please confirm: Consent',
    );
  });

  it('rejects a document without an http(s) url and an unacknowledged acknowledgement', async () => {
    await expectError(submit(cand, items['ID proof'], { url: 'ftp://example.com/id.pdf' }), 'Document must include an http(s) URL');
    await expectError(submit(cand, items.Policy, { acknowledged: false }), 'Please acknowledge this item to continue');
  });

  it("blocks another candidate from submitting someone else's item", async () => {
    await expectError(
      submit(other, items['Personal details'], { blood_group: 'O+', consent: true }),
      'Not allowed to submit this onboarding item',
    );
  });

  it('accepts a valid form and marks it submitted', async () => {
    await submit(cand, items['Personal details'], { blood_group: 'O+', consent: true, nickname: '' });
    const { rows } = await db.query('select status, submitted_at is not null as has_ts from onboarding_items where id = $1', [
      items['Personal details'],
    ]);
    assert.deepEqual(rows[0], { status: 'submitted', has_ts: true });
  });

  it('requires a note to reject, then lets the candidate resubmit a rejected item', async () => {
    await expectError(
      asUser(db, rec, 'select review_onboarding_item($1, false, $2)', [items['Personal details'], '  ']),
      'A note is required when rejecting an item',
    );
    await asUser(db, rec, 'select review_onboarding_item($1, false, $2)', [
      items['Personal details'], 'Blood group format unclear',
    ], { commit: true });
    const { rows } = await db.query('select status, review_note from onboarding_items where id = $1', [
      items['Personal details'],
    ]);
    assert.deepEqual(rows[0], { status: 'rejected', review_note: 'Blood group format unclear' });

    await submit(cand, items['Personal details'], { blood_group: 'B+', consent: true });
    await asUser(db, rec, 'select review_onboarding_item($1, true)', [items['Personal details']], { commit: true });
  });

  it('refuses to resubmit an approved item', async () => {
    await expectError(
      submit(cand, items['Personal details'], { blood_group: 'AB-', consent: true }),
      'This item is already submitted or approved',
    );
  });

  it('completes the case when all required items are approved and notifies company members', async () => {
    await submit(cand, items['ID proof'], { url: 'https://example.com/id.pdf' });
    await asUser(db, rec, 'select review_onboarding_item($1, true)', [items['ID proof']], { commit: true });

    const { rows: mid } = await db.query('select status from onboarding_cases where id = $1', [caseId]);
    assert.equal(mid[0].status, 'active');

    await submit(cand, items.Policy, { acknowledged: true });
    await asUser(db, rec, 'select review_onboarding_item($1, true)', [items.Policy], { commit: true });

    const { rows: c } = await db.query('select status, completed_at is not null as done from onboarding_cases where id = $1', [
      caseId,
    ]);
    assert.deepEqual(c[0], { status: 'completed', done: true });

    const { rows: notes } = await db.query(
      "select user_id from notifications where title = 'Onboarding completed' order by user_id",
    );
    const recipients = notes.map((n) => n.user_id).sort();
    assert.deepEqual(recipients, [a.uid, rec].sort());
  });

  it('lets the candidate read their onboarding but not other candidates', async () => {
    const mine = await asUser(db, cand, 'select id from onboarding_items where case_id = $1', [caseId]);
    assert.equal(mine.rowCount, 3);
    const theirs = await asUser(db, other, 'select id from onboarding_items where case_id = $1', [caseId]);
    assert.equal(theirs.rowCount, 0);
  });
});

describe('onboarding templates', { skip: SKIP }, () => {
  let db;
  let admin;
  let a;
  let b;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    a = await createOwner(db, 'Template Co');
    b = await createOwner(db, 'Template Rival');
    await verifyCompany(db, admin, a.companyId);
    await verifyCompany(db, admin, b.companyId);
  });
  after(async () => {
    await db?.end();
  });

  const save = (uid, id, name, isDefault, items) =>
    asUser(db, uid, 'select save_onboarding_template($1, $2, $3, $4::jsonb) as id', [
      id, name, isDefault, JSON.stringify(items),
    ], { commit: true });

  const itemsOf = async (templateId) =>
    (await db.query('select position, title from onboarding_template_items where template_id = $1 order by position', [
      templateId,
    ])).rows;

  it('creates a template with items in order', async () => {
    const { rows } = await save(a.uid, null, 'Engineering', false, TEMPLATE_ITEMS);
    const id = rows[0].id;
    assert.deepEqual(await itemsOf(id), [
      { position: 0, title: 'Personal details' },
      { position: 1, title: 'ID proof' },
      { position: 2, title: 'Policy' },
    ]);
  });

  it('replaces items on re-save, and keeps the old items when the new payload is invalid', async () => {
    const { rows } = await save(a.uid, null, 'Sales', false, TEMPLATE_ITEMS);
    const id = rows[0].id;
    const again = await save(a.uid, id, 'Sales v2', false, [{ kind: 'task', title: 'Laptop', fields: [] }]);
    assert.equal(again.rows[0].id, id);
    assert.deepEqual(await itemsOf(id), [{ position: 0, title: 'Laptop' }]);

    await expectError(
      save(a.uid, id, 'Sales v3', false, [{ kind: 'bogus', title: 'X', fields: [] }]),
      'Invalid item kind: bogus',
    );
    assert.deepEqual(await itemsOf(id), [{ position: 0, title: 'Laptop' }]);
    const { rows: name } = await db.query('select name from onboarding_templates where id = $1', [id]);
    assert.equal(name[0].name, 'Sales v2');
  });

  it('validates form fields (key, label, type) before saving', async () => {
    await expectError(
      save(a.uid, null, 'Bad fields', false, [
        { kind: 'form', title: 'Form', fields: [{ key: 'x', label: 'X', type: 'color' }] },
      ]),
      'Invalid field type: color',
    );
  });

  it('makes one default per company: a new default clears the previous one', async () => {
    const first = (await save(a.uid, null, 'Default one', true, [])).rows[0].id;
    const second = (await save(a.uid, null, 'Default two', true, [])).rows[0].id;
    const { rows } = await db.query(
      'select id, is_default from onboarding_templates where id = any($1) order by name',
      [[first, second]],
    );
    const flags = Object.fromEntries(rows.map((r) => [r.id, r.is_default]));
    assert.equal(flags[first], false);
    assert.equal(flags[second], true);
    const { rows: count } = await db.query(
      'select count(*)::int as n from onboarding_templates where company_id = $1 and is_default',
      [a.companyId],
    );
    assert.equal(count[0].n, 1);
  });

  it('rejects a direct write that would create a second default', async () => {
    const plain = (await save(a.uid, null, 'Plain', false, [])).rows[0].id;
    await expectError(
      asUser(db, a.uid, 'update onboarding_templates set is_default = true where id = $1', [plain]),
      'duplicate key value violates unique constraint',
    );
  });

  it("refuses to edit another company's template", async () => {
    const mine = (await save(a.uid, null, 'Ours', false, [])).rows[0].id;
    await expectError(save(b.uid, mine, 'Hijacked', false, []), 'Not allowed to edit this template');
  });
});

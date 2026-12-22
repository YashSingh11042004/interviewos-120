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
  expectError,
  nominate,
  resetDatabase,
  verifyCompany,
} from './helpers.mjs';

describe('column privileges, company visibility, openings, consent', { skip: SKIP }, () => {
  let db;
  before(async () => {
    db = await connect();
    await resetDatabase(db);
  });
  after(async () => {
    await db?.end();
  });

  it('blocks a candidate from changing profiles.role but allows full_name', async () => {
    const cand = await createCandidate(db, { fullName: 'Before' });
    await expectError(
      asUser(db, cand, "update profiles set role = 'admin' where id = $1", [cand]),
      'permission denied for table profiles',
    );
    const res = await asUser(db, cand, 'update profiles set full_name = $2 where id = $1', [cand, 'After'], {
      commit: true,
    });
    assert.equal(res.rowCount, 1);
    const { rows } = await db.query('select full_name, role from profiles where id = $1', [cand]);
    assert.deepEqual(rows[0], { full_name: 'After', role: 'candidate' });
  });

  it('hides pending companies from candidates, shows them after admin verification', async () => {
    const admin = await createAdmin(db);
    const owner = await createOwner(db, 'Hidden Co');
    const cand = await createCandidate(db);

    const before1 = await asUser(db, cand, 'select id from companies where id = $1', [owner.companyId]);
    assert.equal(before1.rowCount, 0);

    await asUser(db, admin, 'select admin_set_company_verification($1, $2)', [owner.companyId, 'verified'], {
      commit: true,
    });
    const after1 = await asUser(db, cand, 'select id, verification from companies where id = $1', [owner.companyId]);
    assert.equal(after1.rows[0].verification, 'verified');
  });

  it('rejects admin_set_company_verification from non-admins', async () => {
    const owner = await createOwner(db, 'Not Admin Co');
    const cand = await createCandidate(db);
    await expectError(
      asUser(db, owner.uid, 'select admin_set_company_verification($1, $2)', [owner.companyId, 'verified']),
      'Only platform admins can change company verification',
    );
    await expectError(
      asUser(db, cand, 'select admin_set_company_verification($1, $2)', [owner.companyId, 'verified']),
      'Only platform admins can change company verification',
    );
  });

  it('hides invite codes from candidates and blocks direct verification updates', async () => {
    const owner = await createOwner(db, 'Invite Co');
    const cand = await createCandidate(db);
    const hidden = await asUser(db, cand, 'select code from company_invites where company_id = $1', [owner.companyId]);
    assert.equal(hidden.rowCount, 0);
    const visible = await asUser(db, owner.uid, 'select code from company_invites where company_id = $1', [
      owner.companyId,
    ]);
    assert.equal(visible.rowCount, 1);

    await expectError(
      asUser(db, cand, "update companies set verification = 'verified' where id = $1", [owner.companyId]),
      'permission denied for table companies',
    );
    await expectError(
      asUser(db, owner.uid, "update companies set verification = 'verified' where id = $1", [owner.companyId]),
      'permission denied for table companies',
    );
  });

  it('shows candidates only open openings of verified companies', async () => {
    const admin = await createAdmin(db);
    const a = await createOwner(db, 'Visible Co');
    await verifyCompany(db, admin, a.companyId);
    const open = await createOpening(db, a.uid, a.companyId, { title: 'Open Role' });
    const draft = await createOpening(db, a.uid, a.companyId, { title: 'Draft Role', status: 'draft' });
    const paused = await createOpening(db, a.uid, a.companyId, { title: 'Paused Role', status: 'draft' });
    await asUser(db, a.uid, "update job_openings set status = 'paused' where id = $1", [paused], { commit: true });

    const pending = await createOwner(db, 'Pending Co');
    const pendingDraft = await createOpening(db, pending.uid, pending.companyId, { status: 'draft' });

    const cand = await createCandidate(db);
    const { rows } = await asUser(db, cand, 'select id from job_openings where id = any($1)', [
      [open, draft, paused, pendingDraft],
    ]);
    assert.deepEqual(rows.map((r) => r.id), [open]);
  });

  it('guards opening status: cannot go open while the company is pending', async () => {
    const pending = await createOwner(db, 'Guard Co');
    await expectError(
      asUser(db, pending.uid, "insert into job_openings (company_id, created_by, title, employment_type, work_mode, status) values ($1, $2, 'Blocked Role', 'full_time', 'remote', 'open')", [
        pending.companyId,
        pending.uid,
      ]),
      'Company must be verified before a role can be opened',
    );

    const draft = await createOpening(db, pending.uid, pending.companyId, { status: 'draft' });
    await expectError(
      asUser(db, pending.uid, "update job_openings set status = 'open' where id = $1", [draft]),
      'Company must be verified before a role can be opened',
    );
  });

  it("hides another company's drafts from recruiters and makes their writes no-ops", async () => {
    const admin = await createAdmin(db);
    const a = await createOwner(db, 'Draft Owner Co');
    const b = await createOwner(db, 'Other Co');
    await verifyCompany(db, admin, a.companyId);
    await verifyCompany(db, admin, b.companyId);
    const draft = await createOpening(db, a.uid, a.companyId, { status: 'draft', title: 'Secret Draft' });

    const seen = await asUser(db, b.uid, 'select id from job_openings where id = $1', [draft]);
    assert.equal(seen.rowCount, 0);
    const upd = await asUser(db, b.uid, "update job_openings set title = 'Hacked Title' where id = $1", [draft], {
      commit: true,
    });
    assert.equal(upd.rowCount, 0);
    const del = await asUser(db, b.uid, 'delete from job_openings where id = $1', [draft], { commit: true });
    assert.equal(del.rowCount, 0);
    const { rows } = await db.query('select title from job_openings where id = $1', [draft]);
    assert.equal(rows[0].title, 'Secret Draft');
  });

  it('shows a non-discoverable candidate only after they apply to the company', async () => {
    const admin = await createAdmin(db);
    const a = await createOwner(db, 'Consent Co');
    await verifyCompany(db, admin, a.companyId);
    const other = await createOwner(db, 'Consent Other Co');
    await verifyCompany(db, admin, other.companyId);
    const opening = await createOpening(db, a.uid, a.companyId);

    const shy = await createCandidate(db, { discoverable: false, skills: ['node'] });
    const hidden = await asUser(db, a.uid, 'select user_id from candidate_profiles where user_id = $1', [shy]);
    assert.equal(hidden.rowCount, 0);

    await applyTo(db, shy, opening);
    const shown = await asUser(db, a.uid, 'select user_id from candidate_profiles where user_id = $1', [shy]);
    assert.equal(shown.rowCount, 1);

    const otherSees = await asUser(db, other.uid, 'select user_id from candidate_profiles where user_id = $1', [shy]);
    assert.equal(otherSees.rowCount, 0);
  });

  it('shows discoverable candidates to HR, but not to other candidates', async () => {
    const admin = await createAdmin(db);
    const a = await createOwner(db, 'Talent Co');
    await verifyCompany(db, admin, a.companyId);
    const open = await createCandidate(db, { discoverable: true });
    const hr = await asUser(db, a.uid, 'select user_id from candidate_profiles where user_id = $1', [open]);
    assert.equal(hr.rowCount, 1);

    const peer = await createCandidate(db, { discoverable: false });
    const peerSees = await asUser(db, peer, 'select user_id from candidate_profiles where user_id = $1', [open]);
    assert.equal(peerSees.rowCount, 0);
  });

  it('keeps notifications private and blocks clients from calling notify_* functions', async () => {
    const admin = await createAdmin(db);
    const a = await createOwner(db, 'Notify Co');
    await verifyCompany(db, admin, a.companyId);
    const opening = await createOpening(db, a.uid, a.companyId);
    // Applying notifies the company, never the applicant.
    const cand = await createCandidate(db);
    await applyTo(db, cand, opening);
    const quiet = await asUser(db, cand, 'select user_id from notifications');
    assert.equal(quiet.rowCount, 0);

    // A nomination notifies the nominee, so they have a row to read and mark.
    const nominee = await createCandidate(db, { discoverable: true });
    await nominate(db, a.uid, opening, nominee);
    const mine = await asUser(db, nominee, 'select user_id, title from notifications');
    assert.deepEqual(mine.rows, [{ user_id: nominee, title: 'You were nominated' }]);

    const hrView = await asUser(db, a.uid, 'select title, user_id from notifications where title = $1', [
      'New application',
    ]);
    assert.ok(hrView.rowCount >= 1);
    assert.ok(hrView.rows.every((r) => r.user_id === a.uid));

    await expectError(
      asUser(db, cand, "select notify_user($1, 'x', 'y', null)", [cand]),
      'permission denied for function notify_user',
    );
    await expectError(
      asUser(db, a.uid, "select notify_company($1, 'x', 'y', null)", [a.companyId]),
      'permission denied for function notify_company',
    );

    const marked = await asUser(
      db,
      nominee,
      'update notifications set read_at = now() where user_id = $1',
      [nominee],
      { commit: true },
    );
    assert.equal(marked.rowCount, 1);
    // Someone else's notifications are invisible to this update.
    const foreign = await asUser(db, cand, 'update notifications set read_at = now() where user_id = $1', [nominee], {
      commit: true,
    });
    assert.equal(foreign.rowCount, 0);
    await expectError(
      asUser(db, nominee, "update notifications set title = 'changed' where user_id = $1", [nominee]),
      'permission denied for table notifications',
    );
  });

  it('shows candidates created and stage events but never HR notes; blocks spoofed note actors', async () => {
    const admin = await createAdmin(db);
    const a = await createOwner(db, 'Timeline Co');
    await verifyCompany(db, admin, a.companyId);
    const opening = await createOpening(db, a.uid, a.companyId);
    const cand = await createCandidate(db);
    const sub = await applyTo(db, cand, opening, 'my cover note');
    await asUser(db, a.uid, 'select move_submission($1, $2, $3)', [sub, 'screening', 'Shortlisted'], { commit: true });
    await asUser(
      db,
      a.uid,
      "insert into submission_events (submission_id, actor_id, kind, body) values ($1, $2, 'note', 'internal only')",
      [sub, a.uid],
      { commit: true },
    );

    const candKinds = await asUser(db, cand, 'select kind from submission_events where submission_id = $1 order by id', [
      sub,
    ]);
    assert.deepEqual(candKinds.rows.map((r) => r.kind), ['created', 'stage']);

    const hrKinds = await asUser(db, a.uid, 'select kind from submission_events where submission_id = $1 order by id', [
      sub,
    ]);
    assert.deepEqual(hrKinds.rows.map((r) => r.kind), ['created', 'stage', 'note']);

    await expectError(
      asUser(
        db,
        a.uid,
        "insert into submission_events (submission_id, actor_id, kind, body) values ($1, $2, 'note', 'forged')",
        [sub, cand],
      ),
      'row-level security',
    );
  });

  it('rejects direct writes to pipeline, ledger and onboarding tables', async () => {
    const admin = await createAdmin(db);
    const a = await createOwner(db, 'Direct Write Co');
    await verifyCompany(db, admin, a.companyId);
    const opening = await createOpening(db, a.uid, a.companyId);
    const cand = await createCandidate(db);
    const sub = await applyTo(db, cand, opening);

    const denied = (p) => expectError(p, 'permission denied');
    await denied(asUser(db, cand, "update submissions set stage = 'selected' where id = $1", [sub]));
    await denied(asUser(db, a.uid, "update submissions set stage = 'selected' where id = $1", [sub]));
    await denied(asUser(db, a.uid, 'delete from submissions where id = $1', [sub]));
    await denied(
      asUser(
        db,
        cand,
        "insert into incentives (submission_id, referrer_id, company_id, amount_inr) values ($1, $2, $3, 100)",
        [sub, cand, a.companyId],
      ),
    );
    await denied(asUser(db, cand, "insert into onboarding_cases (submission_id, company_id, candidate_id) values ($1, $2, $3)", [sub, a.companyId, cand]));
    await denied(asUser(db, cand, "update onboarding_items set status = 'approved'"));
  });
});

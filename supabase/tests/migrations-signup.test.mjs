import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SKIP,
  asUser,
  companyOf,
  connect,
  createAdmin,
  createUser,
  expectError,
  inviteCodeOf,
  resetDatabase,
} from './helpers.mjs';

const EXPECTED_TABLES = [
  'profiles', 'companies', 'company_invites', 'company_members', 'candidate_profiles', 'job_openings',
  'onboarding_templates', 'onboarding_template_items', 'submissions', 'submission_events', 'interviews',
  'incentives', 'onboarding_cases', 'onboarding_items', 'notifications', 'day_progress', 'study_sessions',
  'notes', 'revisions', 'job_applications', 'user_state',
];

describe('migrations and signup trigger', { skip: SKIP }, () => {
  let db;
  before(async () => {
    db = await connect();
    await resetDatabase(db);
  });
  after(async () => {
    await db?.end();
  });

  it('applies stubs and every migration on a fresh database', async () => {
    const files = await resetDatabase(db);
    assert.deepEqual(files, [
      '0001_init.sql', '0002_user_state.sql', '0003_hiring_schema.sql', '0004_hiring_rls.sql', '0005_hiring_rpc.sql',
      '0006_marketplace_schema.sql', '0007_marketplace_rls.sql', '0008_marketplace_rpc.sql', '0009_marketplace_storage.sql',
      '0010_resume_vault.sql',
    ]);
    const { rows } = await db.query(
      "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    );
    const names = new Set(rows.map((r) => r.table_name));
    for (const t of EXPECTED_TABLES) assert.ok(names.has(t), `missing table ${t}`);

    const { rows: rls } = await db.query(
      `select relname, relrowsecurity from pg_class
        where relnamespace = 'public'::regnamespace and relkind = 'r' and relname = any($1)`,
      [EXPECTED_TABLES],
    );
    for (const r of rls) assert.equal(r.relrowsecurity, true, `RLS not enabled on ${r.relname}`);
  });

  it('creates a pending company, owner membership and invite for a new recruiter', async () => {
    const hr = await createUser(db, { role: 'hr', companyName: 'Globex Inc', fullName: 'Gina' });
    const { rows } = await db.query(
      `select c.name, c.verification, m.role, p.role as profile_role, p.full_name
         from company_members m
         join companies c on c.id = m.company_id
         join profiles p on p.id = m.user_id
        where m.user_id = $1`,
      [hr],
    );
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0], {
      name: 'Globex Inc', verification: 'pending', role: 'owner', profile_role: 'hr', full_name: 'Gina',
    });
    const code = await inviteCodeOf(db, await companyOf(db, hr));
    assert.match(code, /^[0-9a-f]{8}$/);
  });

  it('joins a second recruiter as recruiter with a valid invite code (case-insensitive)', async () => {
    const owner = await createUser(db, { role: 'hr', companyName: 'Initech' });
    const companyId = await companyOf(db, owner);
    const code = await inviteCodeOf(db, companyId);
    const recruiter = await createUser(db, { role: 'hr', inviteCode: code.toUpperCase() });
    const { rows } = await db.query('select company_id, role from company_members where user_id = $1', [recruiter]);
    assert.deepEqual(rows, [{ company_id: companyId, role: 'recruiter' }]);
  });

  it('rejects an invalid invite code', async () => {
    await expectError(
      createUser(db, { role: 'hr', inviteCode: 'deadbeef' }),
      'Invalid company invite code',
    );
  });

  it('rejects an HR signup without a company name', async () => {
    await expectError(createUser(db, { role: 'hr', companyName: ' ' }), 'Company name is required for recruiter accounts');
    await expectError(createUser(db, { role: 'hr' }), 'Company name is required for recruiter accounts');
  });

  it("turns role 'admin' in metadata into a candidate", async () => {
    const uid = await createUser(db, { role: 'admin' });
    const { rows } = await db.query(
      `select p.role,
              exists (select 1 from candidate_profiles c where c.user_id = p.id) as has_candidate_row
         from profiles p where p.id = $1`,
      [uid],
    );
    assert.deepEqual(rows[0], { role: 'candidate', has_candidate_row: true });
  });

  it('creates an empty candidate_profiles row for candidates', async () => {
    const uid = await createUser(db, { role: 'candidate', fullName: 'Chandra' });
    const { rows } = await db.query(
      'select discoverable, open_to_work, skills from candidate_profiles where user_id = $1',
      [uid],
    );
    assert.deepEqual(rows, [{ discoverable: false, open_to_work: true, skills: [] }]);
  });

  it('keeps admin as a manual-only role (set in SQL, visible to that user)', async () => {
    const admin = await createAdmin(db);
    const { rows } = await asUser(db, admin, 'select role from profiles where id = $1', [admin]);
    assert.equal(rows[0].role, 'admin');
  });
});

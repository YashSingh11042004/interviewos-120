// Shared helpers for the database tests. Not a test file (no *.test.mjs suffix), so node --test skips it.
//
// Each test file calls resetDatabase() in before(). That DROPS the public and auth schemas of the
// database behind TEST_DATABASE_URL, then re-applies stubs.sql and every migration in order.
// Point TEST_DATABASE_URL at a throwaway database only.
import { randomUUID } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.resolve(TESTS_DIR, '..', 'migrations');

export const DB_URL = process.env.TEST_DATABASE_URL;

// Pass this as the `skip` option of describe() so the suite reports a clear reason instead of failing.
export const SKIP = DB_URL
  ? false
  : 'TEST_DATABASE_URL is not set; skipping DB tests (e.g. postgres://postgres:postgres@localhost:55432/postgres)';

export async function connect() {
  const client = new pg.Client({ connectionString: DB_URL });
  await client.connect();
  return client;
}

// Returns the list of migration files that were applied, in order.
export async function resetDatabase(client) {
  await client.query('drop schema if exists public cascade; drop schema if exists auth cascade; create schema public;');
  await client.query(readFileSync(path.join(TESTS_DIR, 'stubs.sql'), 'utf8'));
  const files = readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort();
  for (const file of files) {
    try {
      await client.query(readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8'));
    } catch (err) {
      throw new Error(`migration ${file} failed: ${err.message}`, { cause: err });
    }
  }
  return files;
}

// Run one statement as the given authenticated user (RLS applies). Rolls back unless commit is true.
export async function asUser(client, uid, sql, params = [], { commit = false } = {}) {
  await client.query('begin');
  try {
    await client.query('set local role authenticated');
    await client.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: uid, role: 'authenticated' }),
    ]);
    const res = await client.query(sql, params);
    await client.query(commit ? 'commit' : 'rollback');
    return res;
  } catch (err) {
    await client.query('rollback');
    throw err;
  }
}

// Creates an auth user as postgres (the signup trigger creates the profile and company/candidate rows).
export async function createUser(client, { role = 'candidate', fullName, companyName, inviteCode, meta = {} } = {}) {
  const id = randomUUID();
  const raw = {
    role,
    full_name: fullName ?? `User ${id.slice(0, 8)}`,
    ...(companyName !== undefined ? { company_name: companyName } : {}),
    ...(inviteCode !== undefined ? { invite_code: inviteCode } : {}),
    ...meta,
  };
  await client.query('insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)', [
    id,
    `${id}@test.local`,
    raw,
  ]);
  return id;
}

export async function companyOf(client, uid) {
  const { rows } = await client.query('select company_id from company_members where user_id = $1', [uid]);
  return rows[0]?.company_id ?? null;
}

export async function inviteCodeOf(client, companyId) {
  const { rows } = await client.query('select code from company_invites where company_id = $1', [companyId]);
  return rows[0].code;
}

// Makes an HR owner with a new company (pending verification). Returns { uid, companyId }.
export async function createOwner(client, companyName = 'Acme Labs') {
  const uid = await createUser(client, { role: 'hr', companyName, fullName: `Owner of ${companyName}` });
  return { uid, companyId: await companyOf(client, uid) };
}

// Platform admin: a normal account promoted in SQL (the only way; never self-assignable).
export async function createAdmin(client) {
  const uid = await createUser(client, { fullName: 'Platform admin' });
  await client.query("update profiles set role = 'admin' where id = $1", [uid]);
  return uid;
}

export async function verifyCompany(client, adminId, companyId) {
  await asUser(client, adminId, 'select admin_set_company_verification($1, $2)', [companyId, 'verified'], {
    commit: true,
  });
}

// Candidate who opted in (or not) to discovery. Upserts the candidate_profiles row as the candidate.
export async function createCandidate(client, { discoverable = true, skills = [], fullName } = {}) {
  const uid = await createUser(client, { role: 'candidate', fullName });
  await asUser(
    client,
    uid,
    `insert into candidate_profiles (user_id, headline, skills, discoverable)
     values ($1, 'Engineer', $2, $3)
     on conflict (user_id) do update set skills = excluded.skills, discoverable = excluded.discoverable`,
    [uid, skills, discoverable],
    { commit: true },
  );
  return uid;
}

// Open role as the recruiter. The company must already be verified.
export async function createOpening(client, hrUid, companyId, overrides = {}) {
  const o = {
    title: 'Backend Engineer',
    employment_type: 'full_time',
    work_mode: 'remote',
    skills: ['node', 'postgres'],
    referral_bonus_inr: 0,
    status: 'open',
    ...overrides,
  };
  const { rows } = await asUser(
    client,
    hrUid,
    `insert into job_openings (company_id, created_by, title, employment_type, work_mode, skills, referral_bonus_inr, status)
     values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
    [companyId, hrUid, o.title, o.employment_type, o.work_mode, o.skills, o.referral_bonus_inr, o.status],
    { commit: true },
  );
  return rows[0].id;
}

export async function applyTo(client, candidateUid, openingId, note = '') {
  const { rows } = await asUser(client, candidateUid, 'select apply_to_opening($1, $2) as id', [openingId, note], {
    commit: true,
  });
  return rows[0].id;
}

export async function nominate(client, hrUid, openingId, candidateUid, note = '') {
  const { rows } = await asUser(
    client,
    hrUid,
    'select nominate_candidate($1, $2, $3) as id',
    [openingId, candidateUid, note],
    { commit: true },
  );
  return rows[0].id;
}

export async function move(client, uid, submissionId, toStage, note = '') {
  await asUser(client, uid, 'select move_submission($1, $2, $3)', [submissionId, toStage, note], { commit: true });
}

// Asserts that a promise rejects and that the error message contains `text`. Returns the error.
export async function expectError(promise, text) {
  try {
    await promise;
  } catch (err) {
    if (!String(err.message).includes(text)) {
      throw new Error(`expected error containing "${text}", got: ${err.message}`);
    }
    return err;
  }
  throw new Error(`expected error containing "${text}", but the statement succeeded`);
}

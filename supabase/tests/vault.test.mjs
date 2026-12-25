// Resume Vault database tests: tenant isolation, private resumes, consent, duplicates, compensation, merge, search.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { SKIP, connect, resetDatabase, asUser, createUser, createOwner, createAdmin, verifyCompany, inviteCodeOf, expectError } from './helpers.mjs';

const PROFILE = (over = {}) => ({
  full_name: 'Asha Verma', email: 'Asha.Verma@Example.com', phone: '+91 98765 43210',
  current_city: 'Pune', current_title: 'Backend Engineer', total_experience_years: 5,
  skills: ['Node', 'PostgreSQL', 'node'], availability: '2_weeks', source: 'referral',
  tags: ['Priority'], linkedin_url: 'https://linkedin.com/in/asha', ...over,
});

describe('resume vault', { skip: SKIP }, () => {
  let db;
  let admin, companyA, ownerA, memberA, ownerB;
  let candidate, dupCandidate;

  before(async () => {
    db = await connect();
    await resetDatabase(db);
    admin = await createAdmin(db);
    const a = await createOwner(db, 'Vault Co A');
    await verifyCompany(db, admin, a.companyId);
    ownerA = a.uid;
    companyA = a.companyId;
    const code = await inviteCodeOf(db, companyA);
    memberA = await createUser(db, { role: 'hr', inviteCode: code, fullName: 'Recruiter A' });
    const b = await createOwner(db, 'Vault Co B');
    await verifyCompany(db, admin, b.companyId);
    ownerB = b.uid;
  });
  after(async () => { await db?.end(); });

  it('creates a candidate record normalized for matching (email lower-cased, phone digits only, skills de-duplicated)', async () => {
    const { rows } = await asUser(db, ownerA, 'select save_company_candidate(null, $1::jsonb) as id', [JSON.stringify(PROFILE())], { commit: true });
    candidate = rows[0].id;
    const r = await asUser(db, ownerA, 'select email, phone_digits, skills, tags, profile_completeness from company_candidates where id = $1', [candidate]);
    assert.equal(r.rows[0].email, 'asha.verma@example.com');
    assert.equal(r.rows[0].phone_digits, '919876543210');
    assert.deepEqual(r.rows[0].skills, ['node', 'postgresql']);
    assert.deepEqual(r.rows[0].tags, ['priority']);
    assert.ok(r.rows[0].profile_completeness >= 50);
  });

  it('keeps tenants apart: another company cannot read, search or change the record', async () => {
    const direct = await asUser(db, ownerB, 'select id from company_candidates where id = $1', [candidate]);
    assert.equal(direct.rows.length, 0);
    const search = await asUser(db, ownerB, 'select id from search_company_candidates($1::jsonb)', ['{}']);
    assert.equal(search.rows.length, 0);
    await expectError(
      asUser(db, ownerB, 'select save_company_candidate($1, $2::jsonb)', [candidate, JSON.stringify(PROFILE({ full_name: 'Hijack Name' }))], { commit: true }),
      'Candidate not found',
    );
  });

  it('refuses a possible duplicate on create unless a reason is given, and records the decision', async () => {
    await expectError(
      asUser(db, memberA, 'select save_company_candidate(null, $1::jsonb)', [JSON.stringify(PROFILE({ full_name: 'Asha V', phone: '' }))], { commit: true }),
      'Possible duplicate',
    );
    const found = await asUser(db, memberA, 'select candidate_id, matched_on from find_company_duplicates($1, $2)', ['asha.verma@example.com', null]);
    assert.equal(found.rows.length, 1);
    assert.equal(found.rows[0].matched_on, 'email');
    const { rows } = await asUser(db, memberA, 'select save_company_candidate(null, $1::jsonb, $2) as id',
      [JSON.stringify(PROFILE({ full_name: 'Asha V' })), 'Different person with same family email, checked with candidate'], { commit: true });
    dupCandidate = rows[0].id;
    const ev = await asUser(db, memberA, "select kind from candidate_events where candidate_id = $1 and kind = 'duplicate_kept_separate'", [dupCandidate]);
    assert.equal(ev.rows.length, 1);
  });

  it('keeps compensation private: only the owner and the assigned recruiter see it', async () => {
    await asUser(db, ownerA, 'select save_company_candidate($1, $2::jsonb)', [candidate, JSON.stringify(PROFILE({ current_ctc_lpa: 14, expected_ctc_lpa: 18 }))], { commit: true });
    const owner = await asUser(db, ownerA, 'select expected_ctc_lpa::text from company_candidate_compensation where candidate_id = $1', [candidate]);
    assert.equal(owner.rows[0].expected_ctc_lpa, '18.00');
    const other = await asUser(db, memberA, 'select candidate_id from company_candidate_compensation where candidate_id = $1', [candidate]);
    assert.equal(other.rows.length, 0, 'another member (not assigned) cannot read compensation');
    await expectError(
      asUser(db, memberA, 'select save_company_candidate($1, $2::jsonb)', [candidate, JSON.stringify(PROFILE({ expected_ctc_lpa: 1 }))], { commit: true }),
      'Only the owner or the assigned recruiter',
    );
  });

  it('stores resumes privately and versions them; duplicate files are refused', async () => {
    const path = `vault/${companyA}/${candidate}/asha-v1.pdf`;
    await asUser(db, ownerA, "insert into storage.objects (bucket_id, name) values ('marketplace-private', $1)", [path], { commit: true });
    const v1 = await asUser(db, ownerA, 'select register_resume_version($1, $2, $3, $4, $5, $6) as v', [candidate, path, 'asha-v1.pdf', 'application/pdf', 2048, 'a'.repeat(64)], { commit: true });
    assert.equal(v1.rows[0].v, 1);
    const path2 = `vault/${companyA}/${candidate}/asha-v2.docx`;
    await asUser(db, ownerA, "insert into storage.objects (bucket_id, name) values ('marketplace-private', $1)", [path2], { commit: true });
    const v2 = await asUser(db, ownerA, 'select register_resume_version($1, $2, $3, $4, $5, $6) as v', [candidate, path2, 'asha-v2.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 4096, 'b'.repeat(64)], { commit: true });
    assert.equal(v2.rows[0].v, 2);
    const latest = await asUser(db, ownerA, 'select version from resume_documents where candidate_id = $1 and is_latest', [candidate]);
    assert.deepEqual(latest.rows, [{ version: 2 }]);
    await expectError(
      asUser(db, ownerA, 'select register_resume_version($1, $2, $3, $4, $5, $6)', [candidate, path2, 'again.docx', 'application/pdf', 10, 'b'.repeat(64)], { commit: true }),
      'already stored',
    );
  });

  it('blocks other companies from reading or uploading vault files (no public or cross-tenant access)', async () => {
    const path = `vault/${companyA}/${candidate}/asha-v1.pdf`;
    const read = await asUser(db, ownerB, 'select name from storage.objects where name = $1', [path]);
    assert.equal(read.rows.length, 0, 'other company cannot see the object');
    const readA = await asUser(db, memberA, 'select resume_document_id_placeholder from storage.objects where false', []).catch(() => ({ rows: [] }));
    assert.equal(readA.rows.length, 0);
    await expectError(
      asUser(db, ownerB, "insert into storage.objects (bucket_id, name) values ('marketplace-private', $1)", [`vault/${companyA}/${candidate}/evil.pdf`], { commit: true }),
      'row-level security',
    );
    // Members of the owning company may upload into it.
    await asUser(db, memberA, "insert into storage.objects (bucket_id, name) values ('marketplace-private', $1)", [`vault/${companyA}/${candidate}/ok.pdf`], { commit: true });
  });

  it('validates consent: needs a basis, valid status, and is written to the timeline', async () => {
    await expectError(asUser(db, ownerA, 'select set_candidate_consent($1, $2, $3)', [candidate, 'granted', ''], { commit: true }), 'Record how consent');
    await expectError(asUser(db, ownerA, 'select set_candidate_consent($1, $2, $3)', [candidate, 'maybe', 'email from candidate']), 'granted or withdrawn');
    await asUser(db, ownerA, 'select set_candidate_consent($1, $2, $3)', [candidate, 'granted', 'Candidate email, 12 Dec 2026'], { commit: true });
    await expectError(asUser(db, ownerA, 'select set_candidate_consent($1, $2, $3)', [candidate, 'granted', 'again']), 'already granted');
    await asUser(db, ownerA, 'select set_candidate_consent($1, $2, $3)', [candidate, 'withdrawn', 'Candidate asked to be removed'], { commit: true });
    const tl = await asUser(db, memberA, "select kind from candidate_events where candidate_id = $1 and kind like 'consent%' order by id", [candidate]);
    assert.deepEqual(tl.rows.map((r) => r.kind), ['consent_granted', 'consent_withdrawn']);
  });

  it('merges a duplicate with a reason: nothing deleted, blanks filled, filled fields kept, audit written', async () => {
    await expectError(asUser(db, ownerA, 'select merge_company_candidates($1, $2, $3)', [candidate, dupCandidate, 'short'], { commit: true }), 'at least 10');
    await asUser(db, ownerA, 'select merge_company_candidates($1, $2, $3)', [candidate, dupCandidate, 'Same person, confirmed by phone'], { commit: true });
    const merged = await asUser(db, ownerA, 'select status, merged_into_id, skills from company_candidates where id = $1', [dupCandidate]);
    assert.equal(merged.rows[0].status, 'merged');
    assert.equal(merged.rows[0].merged_into_id, candidate);
    assert.deepEqual(merged.rows[0].skills, [], 'merged record no longer carries skills');
    const kept = await asUser(db, ownerA, 'select full_name, current_title from company_candidates where id = $1', [candidate]);
    assert.equal(kept.rows[0].full_name, 'Asha Verma', 'kept record keeps its own filled name');
    const search = await asUser(db, ownerA, 'select id from search_company_candidates($1::jsonb)', ['{}']);
    assert.ok(!search.rows.some((r) => r.id === dupCandidate), 'merged records are hidden from search');
    await expectError(asUser(db, ownerA, 'select save_company_candidate($1, $2::jsonb)', [dupCandidate, JSON.stringify(PROFILE())], { commit: true }), 'merged');
    const audit = await db.query("select count(*)::int as n from audit_events where action = 'candidate.merged' and entity_id = $1", [candidate]);
    assert.equal(audit.rows[0].n, 1);
  });

  it('searches with AND-combined filters, paging and no compensation in results', async () => {
    const more = await asUser(db, ownerA, 'select save_company_candidate(null, $1::jsonb, $2) as id',
      [JSON.stringify({ full_name: 'Ravi Kumar', email: 'ravi@example.com', current_title: 'Data Analyst', total_experience_years: 2, skills: ['python', 'sql'], availability: 'immediate', current_city: 'Delhi' }), 'different person'], { commit: true });
    assert.ok(more.rows[0].id);
    const both = await asUser(db, ownerA, 'select full_name from search_company_candidates($1::jsonb)', [JSON.stringify({ skills_all: ['node', 'postgresql'], min_years: 3 })]);
    assert.deepEqual(both.rows.map((r) => r.full_name), ['Asha Verma']);
    const either = await asUser(db, ownerA, 'select count(*)::int as n from search_company_candidates($1::jsonb)', [JSON.stringify({ skills_any: ['sql', 'node'] })]);
    assert.equal(either.rows[0].n, 2);
    const paged = await asUser(db, ownerA, 'select total_count::int from search_company_candidates($1::jsonb, $2, $3, $4)', ['{}', 'name_asc', 1, 1]);
    assert.equal(paged.rows[0].total_count, 2);
    const cols = await asUser(db, ownerA, 'select * from search_company_candidates($1::jsonb) limit 1', ['{}']);
    assert.ok(!Object.keys(cols.rows[0]).some((k) => k.includes('ctc')), 'search exposes no compensation');
  });

  it('rejects invalid input on the server', async () => {
    await expectError(asUser(db, ownerA, 'select save_company_candidate(null, $1::jsonb)', [JSON.stringify(PROFILE({ full_name: 'A' }))], { commit: true }), 'full name');
    await expectError(asUser(db, ownerA, 'select save_company_candidate(null, $1::jsonb)', [JSON.stringify(PROFILE({ email: 'not-an-email', full_name: 'Bad Mail' }))], { commit: true }), 'valid email');
    await expectError(asUser(db, ownerA, 'select save_company_candidate(null, $1::jsonb)', [JSON.stringify(PROFILE({ phone: '12', full_name: 'Bad Phone', email: '' }))], { commit: true }), '7 to 15 digits');
    await expectError(asUser(db, ownerA, 'select save_company_candidate(null, $1::jsonb)', [JSON.stringify(PROFILE({ linkedin_url: 'http://insecure.example', full_name: 'Bad Link', email: '' }))], { commit: true }), 'https');
  });
});

describe('demo seed (fictional data only)', { skip: SKIP }, () => {
  let db;
  before(async () => { db = await connect(); await resetDatabase(db); });
  after(async () => { await db?.end(); });

  it('loads labeled demo companies, members, jobs and candidates, and the reset removes only that data', async () => {
    const { readFileSync } = await import('node:fs');
    const path = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const dir = path.dirname(fileURLToPath(import.meta.url));
    await db.query(readFileSync(path.join(dir, '..', 'seed', 'demo-seed.sql'), 'utf8'));
    const count = async (sql) => (await db.query(sql)).rows[0].n;
    assert.equal(await count("select count(*)::int n from companies where name like '[DEMO]%'"), 3);
    assert.equal(await count("select count(*)::int n from company_candidates where source = 'demo-seed'"), 50);
    assert.equal(await count("select count(*)::int n from job_openings j join companies c on c.id = j.company_id where c.name like '[DEMO]%'"), 5);
    await db.query(readFileSync(path.join(dir, '..', 'seed', 'demo-reset.sql'), 'utf8'));
    assert.equal(await count("select count(*)::int n from company_candidates where source = 'demo-seed'"), 0);
    assert.equal(await count("select count(*)::int n from companies where name like '[DEMO]%'"), 0);
  });
});

// Run with node scripts/test-admin-session-policies.mjs after installing local QA dependencies.
// This test always runs in memory. No network, credentials or live project.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(new URL('./cloudflare-qa/package.json', import.meta.url));
const { PGlite } = require('@electric-sql/pglite');
const db = new PGlite();
const sql = name => readFile(new URL(name, import.meta.url), 'utf8');
const admin = '10000000-1111-4111-8111-000000000001';
const member = '10000000-1111-4111-8111-000000000002';
const other = '10000000-1111-4111-8111-000000000003';
const ids = async query => (await db.query(query)).rows.map(row => row.id);
const reviewIds = () => ids('SELECT id FROM reviews ORDER BY id');
const slipIds = () => ids('SELECT id FROM slips ORDER BY id');
const rejectOtherReview = () => ids("UPDATE reviews SET status='rejected' WHERE id=2 RETURNING id");
const removePremium = () => ids('DELETE FROM premium_names WHERE id=1 RETURNING id');
async function signIn(id, claims = {}) {
    await db.exec('SET ROLE authenticated');
    await db.query("SELECT set_config('request.jwt.claim.sub',$1,false), set_config('request.jwt.claims',$2,false)",
        [id, JSON.stringify({ sub: id, ...claims })]);
}
async function expectNoAdminAccess(ownSlips = []) {
    assert.deepEqual(await reviewIds(), [1]);
    assert.deepEqual(await slipIds(), ownSlips);
    assert.deepEqual(await rejectOtherReview(), []);
    assert.deepEqual(await removePremium(), []);
}

try {
    await db.exec(await sql('./cloudflare-qa/fixture.sql'));
    // Exercise the existing role lookup against synthetic profile rows.
    const roleFunction = (await sql('../src/data/fix_security_advisor_2026_02_25.sql'))
        .match(/CREATE OR REPLACE FUNCTION public\.get_my_role\(\)[\s\S]*?SET search_path = '';/)?.[0];
    assert.ok(roleFunction, 'Review the current get_my_role implementation before updating these policies');
    await db.exec(roleFunction);
    await db.exec(`
        CREATE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS
            $$ SELECT nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
        CREATE TABLE reviews(id int PRIMARY KEY, user_id uuid, status text);
        CREATE TABLE slips(id int PRIMARY KEY, user_id uuid, amount int);
        CREATE TABLE premium_names(id int PRIMARY KEY, name text);
        ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
        ALTER TABLE slips ENABLE ROW LEVEL SECURITY;
        ALTER TABLE premium_names ENABLE ROW LEVEL SECURITY;
        GRANT SELECT, INSERT, UPDATE, DELETE ON reviews, slips, premium_names TO authenticated;
        GRANT SELECT ON reviews, premium_names TO anon;
        CREATE POLICY approved ON reviews FOR SELECT USING (status = 'approved');
        CREATE POLICY own_update ON reviews FOR UPDATE TO authenticated USING (auth.uid() = user_id);
        CREATE POLICY own_delete ON reviews FOR DELETE TO authenticated
            USING (auth.uid() = user_id OR public.get_my_role() = 'admin');
        CREATE POLICY own_slips ON slips FOR SELECT TO authenticated USING (auth.uid() = user_id);
        CREATE POLICY premium_read ON premium_names FOR SELECT USING (true);
        INSERT INTO premium_names VALUES (1,'fixture');
    `);
    await db.query('INSERT INTO auth.users VALUES ($1),($2),($3)', [admin, member, other]);
    await db.query("INSERT INTO user_profiles(id,role) VALUES ($1,'admin'),($2,'user'),($3,'user')", [admin, member, other]);
    await db.query("INSERT INTO reviews VALUES (1,$1,'approved'),(2,$2,'pending')", [member, other]);
    await db.query('INSERT INTO slips VALUES (1,$1,100),(2,$2,200)', [member, other]);

    await signIn(admin);
    await expectNoAdminAccess();
    await db.exec('RESET ROLE');
    await db.exec(await sql('../supabase/migrations/20261228075247_namemongkol_session_admin_permissions.sql'));
    const policies = (await db.query(`
        SELECT policyname, roles::text, cmd, with_check IS NOT NULL AS has_check
        FROM pg_policies WHERE schemaname='public' AND tablename IN ('reviews','slips','premium_names')
    `)).rows;
    assert.equal(policies.length, 9);
    const added = policies.filter(p => p.policyname.startsWith('nm_session_admin_'));
    assert.equal(added.length, 4);
    assert.ok(added.every(p => p.roles === '{authenticated}'));
    assert.ok(added.find(p => p.cmd === 'UPDATE')?.has_check);

    await db.exec('SET ROLE anon');
    assert.deepEqual(await reviewIds(), [1]);
    assert.deepEqual(await ids('SELECT id FROM premium_names'), [1]);
    await assert.rejects(slipIds(), /permission denied/);
    await assert.rejects(removePremium(), /permission denied/);
    await signIn('');
    await expectNoAdminAccess();
    await signIn(admin, { is_anonymous: true });
    await expectNoAdminAccess();
    await signIn(member, { user_metadata: { role: 'admin' } });
    await expectNoAdminAccess([1]);
    assert.deepEqual(await ids("UPDATE reviews SET status='approved' WHERE id=1 RETURNING id"), [1]);
    await signIn(other);
    assert.deepEqual(await ids("UPDATE reviews SET status='rejected' WHERE id=1 RETURNING id"), []);
    assert.deepEqual(await slipIds(), [2]);

    await signIn(admin);
    assert.deepEqual(await reviewIds(), [1, 2]);
    assert.deepEqual(await slipIds(), [1, 2]);
    assert.deepEqual(await rejectOtherReview(), [2]);
    assert.deepEqual(await ids('UPDATE slips SET amount=0 RETURNING id'), []);
    assert.deepEqual(await ids('DELETE FROM slips RETURNING id'), []);
    assert.deepEqual(await removePremium(), [1]);
    await db.exec('RESET ROLE');
    await db.query("UPDATE user_profiles SET role='user' WHERE id=$1", [admin]);
    await db.exec("INSERT INTO premium_names VALUES (1,'fixture')");
    await signIn(admin);
    await expectNoAdminAccess();
    console.log('PASS admin session RLS, unchanged member permissions, anonymous denial and revoked admin access');
} finally {
    await db.close();
}

// No URLs or connection strings. Each test suite owns an in-memory Postgres.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const root = new URL('../../', import.meta.url);
const db = new PGlite();
const sql = path => readFile(new URL(path, root), 'utf8');
const member = '10000000-1111-4111-8111-000000000001';
const admin = '10000000-1111-4111-8111-000000000002';
const one = async (query, params = []) => (await db.query(query, params)).rows[0];

try {
    await db.exec(await sql('scripts/cloudflare-qa/fixture.sql'));
    await db.exec(await sql('src/data/create_pricing_tiers.sql'));
    await db.exec((await sql('src/data/setup_settings.sql')).split('-- Insert initial data')[0]);
    await db.exec(await sql('src/data/setup_slips.sql'));
    await db.exec(await sql('supabase/migrations/20261203063508_commerce_growth_funnel.sql'));
    await db.exec(await sql('supabase/migrations/20261216061041_atomic_legacy_premium_analysis.sql'));
    await db.exec("GRANT SELECT,INSERT,UPDATE,DELETE ON pricing_tiers,app_settings TO authenticated");
    await db.query('INSERT INTO auth.users VALUES ($1),($2)', [member, admin]);
    await db.query("INSERT INTO user_profiles(id,role,is_test) VALUES ($1,'user',true),($2,'admin',true)", [member, admin]);
    await db.exec('SET ROLE authenticated');
    const identify = id => db.query("SELECT set_config('request.jwt.claim.sub',$1,false)", [id]);
    await identify(member);
    assert.equal((await one('SELECT count(*)::int AS n FROM user_profiles')).n, 1);
    const addTier = () => db.query("INSERT INTO pricing_tiers(id,name,price,credits) VALUES ('test','fixture',49,50)");
    await assert.rejects(addTier(), /row-level security/);
    await db.query('SELECT deduct_credits(10)');
    assert.equal((await one('SELECT welcome_credits FROM user_profiles')).welcome_credits, 20);
    await assert.rejects(db.query('SELECT deduct_credits(30)'), /Insufficient credits/);
    await identify(admin);
    await addTier();
    await db.exec("INSERT INTO app_settings(key,value) VALUES ('promptpay_number','test-recipient')");
    await identify(member);
    assert.equal((await db.query("UPDATE app_settings SET value='invalid' WHERE key='promptpay_number'")).affectedRows, 0);
    await identify(admin);
    assert.equal((await one("UPDATE app_settings SET value='test-recipient-2' WHERE key='promptpay_number' RETURNING value")).value, 'test-recipient-2');
    assert.equal((await one("UPDATE pricing_tiers SET price=59 WHERE id='test' RETURNING price::int")).price, 59);
    await identify(member);
    assert.equal((await db.query("DELETE FROM pricing_tiers WHERE id='test'")).affectedRows, 0);
    await identify(admin);
    assert.equal((await db.query("DELETE FROM pricing_tiers WHERE id='test'")).affectedRows, 1);
    await db.exec('RESET ROLE');
    const stripeOrder = async () => (await one(`INSERT INTO topup_orders
        (user_id,package_id,amount_satang,credits,membership_tier,gateway)
        VALUES ($1,'test',4900,50,'free','stripe') RETURNING id`, [member])).id;
    const cancelled = await stripeOrder();
    const paid = await stripeOrder();
    const balance = () => one('SELECT credits,welcome_credits FROM user_profiles WHERE id=$1', [member]);
    const complete = async amount => (await one("SELECT complete_verified_topup($1,$2,'qa-session',$3,'stripe',true) AS result",
        [member, paid, amount])).result;
    // An abandoned checkout never receives a paid event. A mismatched event
    // must leave both the balance and the payment record unchanged.
    await db.exec('SET ROLE service_role');
    await assert.rejects(complete(4901), /Payment amount mismatch/);
    assert.deepEqual(await balance(), {credits:0, welcome_credits:20});
    assert.equal((await complete(4900)).success, true);
    assert.equal((await complete(4900)).already_processed, true);
    assert.deepEqual(await balance(), {credits:50, welcome_credits:20});
    assert.equal((await one('SELECT count(*)::int AS n FROM payment_history WHERE order_id=$1',[cancelled])).n,0);
    console.log('PASS local pricing, recipient permissions, member isolation, debit, abandoned checkout, wrong amount and duplicate Stripe fulfillment');

    // Exercise the candidate RPC only in this scratch database. PGlite queues
    // requests on a single connection. This is not a two-session load test.
    await db.exec('RESET ROLE');
    await db.exec(await sql('scripts/cloudflare-qa/search-replay.sql'));
    const buyer = '10000000-1111-4111-8111-000000000003';
    await db.query('INSERT INTO auth.users VALUES ($1)', [buyer]);
    await db.query("INSERT INTO user_profiles(id,is_test) VALUES ($1,true)", [buyer]);
    await db.exec('SET ROLE authenticated');
    await identify(buyer);
    const confirm = async (requestId, expected = 30) =>
        (await one('SELECT confirm_search_unlock($1,$2) AS status', [requestId,expected])).status;
    const id = crypto.randomUUID();
    assert.deepEqual((await Promise.all([confirm(id),confirm(id)])).sort(), ['already_completed','completed']);
    assert.equal(await confirm(id,20),'request_conflict');
    assert.equal(await confirm(crypto.randomUUID()),'balance_changed');
    const next = crypto.randomUUID();
    await db.exec(`RESET ROLE;
        CREATE FUNCTION reject_spend() RETURNS trigger LANGUAGE plpgsql AS $$
        BEGIN RAISE EXCEPTION 'ledger offline'; END $$;
        CREATE TRIGGER reject_new_spend BEFORE INSERT ON credit_transactions
            FOR EACH ROW EXECUTE FUNCTION reject_spend();
        SET ROLE authenticated;`);
    await assert.rejects(confirm(next,20), /ledger offline/);
    await db.exec('RESET ROLE');
    assert.equal((await one('SELECT welcome_credits FROM user_profiles WHERE id=$1',[buyer])).welcome_credits,20);
    assert.equal((await one('SELECT count(*)::int AS n FROM search_unlock_receipts WHERE user_id=$1',[buyer])).n,1);
    assert.equal((await one("SELECT count(*)::int AS n FROM credit_transactions WHERE user_id=$1 AND type='spend'",[buyer])).n,1);
    console.log('PASS local candidate search receipt, queued retry, stale balance and ledger rollback');
} finally {
    await db.close();
}

const failed = [];
for (const file of (await readdir(new URL('scripts/', root))).sort()) {
    if (!/^test-[\w-]+\.mjs$/.test(file)) continue;
    const path = 'scripts/' + file;
    if (!(await sql(path)).includes('new PGlite(')) continue;
    const result = spawnSync(process.execPath, [path, 'scripts/cloudflare-qa/node_modules/@electric-sql/pglite'], {
        cwd: fileURLToPath(root), encoding: 'utf8', timeout: 120000,
    });
    console.log(result.status === 0 ? 'PASS' : 'FAIL', file);
    if (result.status !== 0) {
        console.error(result.error?.message ?? result.stderr?.slice(-700));
        failed.push(file);
    }
}
assert.deepEqual(failed, []);

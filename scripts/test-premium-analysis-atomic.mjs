import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const require = createRequire(import.meta.url);
const { PGlite } = require(path.resolve(process.argv[2] ?? 'scratch/growth-test-deps/node_modules/@electric-sql/pglite'));
const db = new PGlite();
const owner = randomUUID(), other = randomUUID(), hash = 'a'.repeat(64);
const input = { surname: 'fixture', birthDate: '2000-01-01', birthTime: '12:00', focus: 'WEALTH', astDay: 'saturday' };
const snapshot = Array.from({ length: 20 }, (_, i) => ({ name: `fixture-${i}`, grade: 'A', totalScore: 54, notes: [] }));
try {
    await db.exec(`
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
        CREATE SCHEMA auth; CREATE TABLE auth.users(id uuid PRIMARY KEY);
        CREATE TABLE public.user_profiles(id uuid PRIMARY KEY REFERENCES auth.users(id),
            credits integer NOT NULL DEFAULT 0 CHECK(credits>=0), welcome_credits integer NOT NULL DEFAULT 0 CHECK(welcome_credits>=0),
            welcome_credits_granted_at timestamptz,tier text DEFAULT 'vvip',role text DEFAULT 'user',is_test boolean DEFAULT false);
        CREATE TABLE public.credit_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,type text,description text,created_at timestamptz DEFAULT now());
        CREATE TABLE public.analysis_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,input_data jsonb,result_data jsonb,created_at timestamptz DEFAULT now());
        CREATE TABLE public.user_action_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,event_name text,button_key text,page_path text,user_id uuid,metadata jsonb);
        CREATE FUNCTION guard_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
            IF (NEW.credits IS DISTINCT FROM OLD.credits OR NEW.welcome_credits IS DISTINCT FROM OLD.welcome_credits)
                AND current_setting('app.bypass_credit_check',true) IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Protected balance'; END IF;
            RETURN NEW;
        END $$;
        CREATE TRIGGER guard_fixture BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION guard_fixture();
    `);
    const commerce = await readFile('supabase/migrations/20261203063508_commerce_growth_funnel.sql', 'utf8');
    await db.exec(commerce.slice(commerce.indexOf('CREATE TABLE public.premium_analysis_drafts'), commerce.indexOf('-- Protect the newly added test flag')));
    const migration = (await readdir('supabase/migrations')).find(name => name.endsWith('_atomic_legacy_premium_analysis.sql'));
    assert.ok(migration, 'Atomic premium analysis migration must exist');
    await db.exec(await readFile(path.join('supabase/migrations', migration), 'utf8'));
    await db.exec('GRANT USAGE ON SCHEMA public,auth TO service_role; GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role; GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;');
    await db.query('INSERT INTO auth.users(id) VALUES($1),($2)', [owner, other]);
    await db.query('INSERT INTO public.user_profiles(id) VALUES($1),($2)', [owner, other]);
    const balance = async () => (await db.query('SELECT credits,welcome_credits FROM public.user_profiles WHERE id=$1', [owner])).rows[0];
    const counts = async () => (await db.query(`SELECT (SELECT count(*)::int FROM public.credit_transactions WHERE type='spend') AS spends,
        (SELECT count(*)::int FROM public.analysis_history) AS histories,(SELECT count(*)::int FROM public.premium_analysis_drafts) AS results,
        (SELECT count(*)::int FROM public.user_action_events) AS events`)).rows[0];
    async function reset(credits, welcome = 0, age = '1 day', tier = 'vvip') {
        await db.exec("SELECT set_config('app.bypass_credit_check','true',false)");
        await db.query("UPDATE public.user_profiles SET credits=$1,welcome_credits=$2,welcome_credits_granted_at=now()-$3::interval,tier=$4 WHERE id=$5", [credits, welcome, age, tier, owner]);
        await db.exec("SELECT set_config('app.bypass_credit_check','',false)");
    }
    async function complete(id = randomUUID(), options = {}) {
        return (await db.query('SELECT public.complete_legacy_premium_analysis($1,$2,$3,$4,$5) AS result',
            [options.user ?? owner, id, options.hash ?? hash, options.input ?? input, options.snapshot ?? snapshot])).rows[0].result;
    }
    await db.exec('SET ROLE authenticated');
    await assert.rejects(complete(), /permission denied/);
    await db.exec('RESET ROLE');
    await db.exec('SET ROLE anon'); await assert.rejects(complete(), /permission denied/); await db.exec('RESET ROLE');
    await db.exec('SET ROLE service_role');
    assert.equal((await complete()).status, 'insufficient_credits');
    assert.deepEqual(await counts(), { spends: 0, histories: 0, results: 0, events: 0 });
    await db.exec('RESET ROLE'); await reset(0, 30); await db.exec('SET ROLE service_role');
    const firstId = randomUUID();
    assert.equal((await complete(firstId)).remaining_credits, 0);
    assert.deepEqual(await balance(), { credits: 0, welcome_credits: 0 });
    assert.equal((await complete(firstId)).status, 'already_completed');
    assert.deepEqual((await complete(firstId, { snapshot: [{ name: 'changed catalog' }] })).results, snapshot);
    assert.deepEqual(await counts(), { spends: 1, histories: 1, results: 1, events: 1 });
    const ledger = (await db.query("SELECT metadata FROM public.credit_transactions WHERE type='spend'")).rows[0].metadata;
    assert.equal(ledger.welcome_credits_spent, 30); assert.equal(ledger.purchased_credits_spent, 0);
    assert.equal(ledger.request_id, firstId); assert.equal(ledger.server_verified, true);
    assert.equal((await complete(firstId, { user: other })).status, 'not_found');
    assert.equal((await complete(firstId, { hash: 'b'.repeat(64) })).status, 'conflict');
    assert.equal((await complete(firstId, { input: { ...input, surname: 'changed' } })).status, 'conflict');
    await db.exec('RESET ROLE'); await reset(30, 0, '1 day', 'pro'); await db.exec('SET ROLE service_role');
    assert.equal((await complete()).status, 'membership_required');
    // Previously paid results remain recoverable after tier/balance changes.
    assert.equal((await complete(firstId)).status, 'already_completed');

    await db.exec('RESET ROLE'); await reset(20, 10); await db.exec('SET ROLE service_role');
    const mixedId = randomUUID(); assert.equal((await complete(mixedId)).remaining_credits, 0);
    const mixed = (await db.query("SELECT metadata FROM public.credit_transactions WHERE metadata->>'request_id'=$1", [mixedId])).rows[0].metadata;
    assert.equal(mixed.welcome_credits_spent, 10); assert.equal(mixed.purchased_credits_spent, 20);
    await db.exec('RESET ROLE'); await reset(29, 30, '31 days'); await db.exec('SET ROLE service_role');
    const beforeInsufficient = await counts(); assert.equal((await complete()).status, 'insufficient_credits');
    assert.deepEqual(await counts(), beforeInsufficient);
    assert.deepEqual(await balance(), { credits: 29, welcome_credits: 30 });
    await db.exec('RESET ROLE'); await reset(30, 30, '31 days'); await db.exec('SET ROLE service_role');
    const expiredId = randomUUID(); assert.equal((await complete(expiredId)).remaining_credits, 0);
    assert.deepEqual(await balance(), { credits: 0, welcome_credits: 0 });
    assert.equal((await db.query("SELECT count(*)::int AS count FROM public.credit_transactions WHERE type='expire'")).rows[0].count, 1);
    await complete(expiredId);
    assert.equal((await db.query("SELECT count(*)::int AS count FROM public.credit_transactions WHERE type='expire'")).rows[0].count, 1);

    await db.exec('RESET ROLE'); await reset(30); await db.exec('SET ROLE service_role');
    const beforeEmpty = await counts(); await assert.rejects(complete(randomUUID(), { snapshot: [] }), /Invalid result count/);
    assert.deepEqual(await counts(), beforeEmpty); assert.deepEqual(await balance(), { credits: 30, welcome_credits: 0 });

    // Inject a failure after wallet updates. The entire result/history/debit must roll back.
    await db.exec('RESET ROLE');
    await db.exec(`CREATE FUNCTION fail_ledger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'ledger offline'; END $$;
        CREATE TRIGGER fail_ledger BEFORE INSERT ON public.credit_transactions FOR EACH ROW EXECUTE FUNCTION fail_ledger();`);
    await db.exec('SET ROLE service_role');
    const failedId = randomUUID(), beforeFailure = await counts();
    await assert.rejects(complete(failedId), /ledger offline/);
    assert.deepEqual(await balance(), { credits: 30, welcome_credits: 0 }); assert.deepEqual(await counts(), beforeFailure);
    await db.exec('RESET ROLE'); await db.exec('DROP TRIGGER fail_ledger ON public.credit_transactions'); await db.exec('SET ROLE service_role');
    assert.equal((await complete(failedId)).status, 'completed');
    assert.equal((await complete(failedId)).status, 'already_completed');

    await db.exec('RESET ROLE'); await reset(30); await db.exec('SET ROLE service_role');
    const queuedId = randomUUID(), beforeQueued = await counts();
    const queued = await Promise.all([complete(queuedId), complete(queuedId)]);
    assert.deepEqual(queued.map(value => value.status).sort(), ['already_completed', 'completed']);
    assert.equal((await counts()).spends, beforeQueued.spends + 1);
    await db.exec('RESET ROLE'); await reset(30); await db.exec('SET ROLE service_role');
    const competing = await Promise.all([complete(), complete()]);
    assert.deepEqual(competing.map(value => value.status).sort(), ['completed', 'insufficient_credits']);
    assert.deepEqual(await balance(), { credits: 0, welcome_credits: 0 });
    console.log('PASS: atomic premium analysis; permissions, VVIP gate, welcome/mixed/expired balances, owner isolation, zero-balance recovery, immutable retries, empty results, ledger source split, full rollback and queued duplicate/competing requests. PGlite queues a single connection; production multi-connection contention is not simulated.');
} finally { await db.close(); }

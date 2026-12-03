import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { PGlite } = require(path.resolve(process.argv[2] ?? 'scratch/growth-test-deps/node_modules/@electric-sql/pglite'));
const db = new PGlite();
const a = '10000000-0000-4000-8000-000000000001', b = '10000000-0000-4000-8000-000000000002', admin = '10000000-0000-4000-8000-000000000003';
const hash = 'a'.repeat(64), context = { segment: 'baby', session_id: 'fixture_session', entry_path: '/articles/example', traffic_source: 'google_organic' };
const snapshot = Array.from({ length: 20 }, (_, i) => ({ name: `ชื่อ${i}`, grade: 'A', totalScore: 54, meaning: 'ข้อมูลทดสอบ', notes: [] }));
try {
    await db.exec(`
        CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role BYPASSRLS;
        CREATE SCHEMA auth;
        CREATE TABLE auth.users(id uuid PRIMARY KEY);
        CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
        GRANT USAGE ON SCHEMA auth TO authenticated,service_role;
        CREATE TABLE public.user_profiles(id uuid PRIMARY KEY REFERENCES auth.users(id),credits integer DEFAULT 0,welcome_credits integer DEFAULT 0,welcome_credits_granted_at timestamptz,role text DEFAULT 'user',tier text DEFAULT 'free',created_at timestamptz DEFAULT now());
        CREATE TABLE public.payment_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),session_id text UNIQUE NOT NULL,user_id uuid NOT NULL,amount integer NOT NULL,credits integer NOT NULL,status text NOT NULL,created_at timestamptz DEFAULT now());
        CREATE TABLE public.credit_transactions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,amount integer,type text,description text,created_at timestamptz DEFAULT now());
        CREATE TABLE public.slips(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),trans_id text UNIQUE,slip_ref text,file_hash text,sender_name text,user_id uuid,amount numeric,created_at timestamptz DEFAULT now());
        CREATE TABLE public.analysis_history(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid,type text,input_data jsonb,result_data jsonb,created_at timestamptz DEFAULT now());
        CREATE TABLE public.user_action_events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,event_name text,button_key text,page_path text,user_id uuid,session_id text,metadata jsonb DEFAULT '{}',created_at timestamptz DEFAULT now());
        CREATE FUNCTION guard_fixture() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
            IF (NEW.credits IS DISTINCT FROM OLD.credits OR NEW.welcome_credits IS DISTINCT FROM OLD.welcome_credits OR NEW.tier IS DISTINCT FROM OLD.tier)
              AND current_setting('app.bypass_credit_check',true) IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Protected balance'; END IF;
            RETURN NEW;
        END $$;
        CREATE TRIGGER guard_fixture BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION guard_fixture();
        INSERT INTO auth.users VALUES('${a}'),('${b}'),('${admin}');
        INSERT INTO public.user_profiles(id,role) VALUES('${a}','user'),('${b}','user'),('${admin}','admin');
        GRANT SELECT ON public.user_profiles TO authenticated;
        CREATE FUNCTION public.increment_credits(user_uuid uuid,amount integer) RETURNS void LANGUAGE sql AS $$SELECT$$;
        CREATE FUNCTION public.add_credits_v3(credit_amount integer,payment_amount integer,slip_ref text) RETURNS void LANGUAGE sql AS $$SELECT$$;
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20261203063508_commerce_growth_funnel.sql', import.meta.url), 'utf8'));
    async function asService(callback) {
        await db.exec('SET ROLE service_role');
        try { return await callback(); } finally { await db.exec('RESET ROLE'); }
    }
    async function order(user = a, tier = 'pro', credits = 350, price = 24900) {
        return (await db.query(`INSERT INTO public.topup_orders(user_id,package_id,amount_satang,credits,membership_tier,gateway,context) VALUES($1,$2,$3,$4,$5,'slip2go',$6) RETURNING id`, [user,tier==='vvip'?'tier_whale':tier==='pro'?'tier_pro':'tier_starter',price,credits,tier,context])).rows[0].id;
    }
    async function complete(id, reference, user = a, amount = 24900, isTest = false) {
        return asService(async () => (await db.query('SELECT public.complete_verified_topup($1,$2,$3,$4,$5,$6,$7) AS result',[user,id,reference,amount,'slip2go',isTest,{trans_id:reference,slip_ref:reference,file_hash:reference}])).rows[0].result);
    }
    async function profile(user = a) { return (await db.query('SELECT credits,welcome_credits,tier FROM public.user_profiles WHERE id=$1',[user])).rows[0]; }
    async function reset(credits, welcome = 0, age = '1 day', tier = 'pro') {
        await db.exec(`SELECT set_config('app.bypass_credit_check','true',false)`);
        await db.query(`UPDATE public.user_profiles SET credits=$1,welcome_credits=$2,welcome_credits_granted_at=now()-$3::interval,tier=$4 WHERE id=$5`,[credits,welcome,age,tier,a]);
        await db.exec(`SELECT set_config('app.bypass_credit_check','',false)`);
    }
    async function draft(options = {}) {
        return (await db.query(`INSERT INTO public.premium_analysis_drafts(token_hash,input,snapshot,context,expires_at) VALUES($1,$2,$3,$4,now()+$5::interval) RETURNING id`,[hash,{surname:'ข้อมูลทดสอบ',segment:'baby'},options.snapshot??snapshot,context,options.age??'1 day'])).rows[0].id;
    }
    async function unlock(id, user = a, token = hash) {
        return asService(async () => (await db.query('SELECT public.unlock_premium_analysis($1,$2,$3,gen_random_uuid()) AS result',[user,id,token])).rows[0].result);
    }

    const firstOrder = await order();
    const first = await complete(firstOrder,'bank-first');
    assert.equal(first.credits,350); assert.equal(first.tier,'pro');
    assert.deepEqual(await profile(),{credits:350,welcome_credits:0,tier:'pro'});
    assert.equal((await complete(firstOrder,'bank-first')).already_processed,true);
    assert.equal((await profile()).credits,350);
    await assert.rejects(complete(firstOrder,'bank-first',b),/Order unavailable/);
    await assert.rejects(complete(await order(),'bank-first'),/Payment reference already used/);
    await assert.rejects(complete(await order(),'wrong-amount',a,8900),/Payment amount mismatch/);

    const firstDraft = await draft();
    const opened = await unlock(firstDraft);
    assert.equal(opened.status,'unlocked'); assert.equal(opened.results.length,20); assert.equal(opened.remaining_credits,320);
    assert.equal((await unlock(firstDraft)).status,'already_unlocked');
    assert.equal((await profile()).credits,320);
    assert.equal((await unlock(firstDraft,b)).status,'not_found');
    assert.equal((await unlock(firstDraft,a,'b'.repeat(64))).status,'not_found');
    assert.equal((await unlock(await draft({age:'-1 day'}))).status,'expired');
    assert.equal((await unlock(await draft({snapshot:snapshot.slice(0,3)}))).status,'too_few_results');

    await reset(30,30);
    assert.equal((await unlock(await draft())).remaining_credits,30);
    assert.deepEqual(await profile(),{credits:30,welcome_credits:0,tier:'pro'});
    await reset(29,30,'31 days');
    assert.equal((await unlock(await draft())).status,'insufficient_credits');
    await reset(30,30,'31 days');
    assert.equal((await unlock(await draft())).remaining_credits,0);
    assert.deepEqual(await profile(),{credits:0,welcome_credits:0,tier:'pro'});
    await reset(100,0,'1 day','free');
    assert.equal((await unlock(await draft())).status,'membership_required');

    await reset(0,0,'1 day','vvip');
    const smallOrder = await order(a,'free',100,8900);
    assert.equal((await complete(smallOrder,'bank-small',a,8900)).tier,'vvip');
    assert.equal((await profile()).tier,'vvip');

    // Fail the ledger after the payment/profile writes: all effects must roll back.
    await db.exec(`CREATE FUNCTION fail_ledger() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Simulated ledger failure'; END $$;
      CREATE TRIGGER fail_ledger BEFORE INSERT ON public.credit_transactions FOR EACH ROW EXECUTE FUNCTION fail_ledger();`);
    const failedOrder = await order();
    const beforeFailure = await profile();
    await assert.rejects(complete(failedOrder,'bank-rollback'),/Simulated ledger failure/);
    assert.deepEqual(await profile(),beforeFailure);
    assert.equal((await db.query(`SELECT count(*)::integer AS n FROM public.payment_history WHERE session_id='bank-rollback'`)).rows[0].n,0);
    assert.equal((await db.query(`SELECT count(*)::integer AS n FROM public.slips WHERE slip_ref='bank-rollback'`)).rows[0].n,0);
    const failedDraft = await draft();
    await assert.rejects(unlock(failedDraft),/Simulated ledger failure/);
    assert.deepEqual(await profile(),beforeFailure);
    assert.equal((await db.query('SELECT unlocked_at FROM public.premium_analysis_drafts WHERE id=$1',[failedDraft])).rows[0].unlocked_at,null);
    await db.exec('DROP TRIGGER fail_ledger ON public.credit_transactions');

    // Legacy spend callers now create a ledger entry and enforce a positive amount.
    await reset(50,10);
    await db.query(`SELECT set_config('request.jwt.claim.sub',$1,false)`,[a]);
    await db.exec('SET ROLE authenticated');
    await db.query('SELECT public.deduct_credits($1)',[15]);
    await assert.rejects(db.query('SELECT public.deduct_credits($1)',[-15]),/Positive amount/);
    await assert.rejects(db.query('SELECT * FROM public.premium_analysis_drafts'),/permission denied/);
    await assert.rejects(db.query('SELECT public.complete_verified_topup($1,$2,$3,24900,\'slip2go\')',[a,firstOrder,'forged']),/permission denied/);
    await assert.rejects(db.query('SELECT public.increment_credits($1,10000)',[a]),/permission denied/);
    await db.exec('RESET ROLE');
    assert.deepEqual(await profile(),{credits:45,welcome_credits:0,tier:'pro'});

    // Admin/test receipts are excluded, unknown costs stay unknown.
    await complete(await order(admin),'bank-admin',admin);
    await complete(await order(b),'bank-test',b,24900,true);
    const metrics = await asService(async () => (await db.query("SELECT public.admin_commerce_metrics(current_date-30,current_date) AS result")).rows[0].result);
    assert.equal(metrics.stats.totalUsers,2);
    assert.equal(metrics.summary.buyers,1);
    assert.equal(metrics.summary.transactions,2);
    assert.equal(metrics.summary.grossRevenue,338);
    assert.equal(metrics.summary.netRevenue,null);
    assert.equal(metrics.summary.missingCosts,2);
    await db.exec('UPDATE public.payment_history SET gateway_fee_satang=100,service_cost_satang=200 WHERE NOT is_test');
    const withCosts = await asService(async () => (await db.query("SELECT public.admin_commerce_metrics(current_date-30,current_date) AS result")).rows[0].result);
    assert.equal(withCosts.summary.netRevenue,332);
    await reset(30,30);
    const aiRequest = '20000000-0000-4000-8000-000000000001';
    const ai = async (key='aura', fingerprint=hash) => asService(async () => (await db.query('SELECT public.complete_paid_service($1,$2,$3,$4,$5) AS result',[a,aiRequest,key,fingerprint,{success:true,data:{fixture:true}}])).rows[0].result);
    assert.equal((await ai()).status,'completed');
    assert.deepEqual(await profile(),{credits:30,welcome_credits:20,tier:'pro'});
    assert.equal((await ai()).status,'already_completed');
    assert.deepEqual(await profile(),{credits:30,welcome_credits:20,tier:'pro'});
    await assert.rejects(ai('palm'),/Request ID already used/);
    await assert.rejects(ai('aura','b'.repeat(64)),/Request ID already used/);
    console.log('Commerce SQL passed: ordinary member payment, 350→320 credits, retry, ownership, amounts, tier preservation, expiry, welcome priority, rollback, RLS, ledger and revenue/cost reports.');
} finally { await db.close(); }

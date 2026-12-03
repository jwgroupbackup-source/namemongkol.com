-- All money and paid-result writes use trusted, service-only transactions.
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;
ALTER TABLE public.payment_history
    ADD COLUMN IF NOT EXISTS amount_satang integer,
    ADD COLUMN IF NOT EXISTS order_id uuid,
    ADD COLUMN IF NOT EXISTS gateway text,
    ADD COLUMN IF NOT EXISTS package_id text,
    ADD COLUMN IF NOT EXISTS context jsonb NOT NULL DEFAULT '{}',
    ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS gateway_fee_satang integer CHECK (gateway_fee_satang >= 0),
    ADD COLUMN IF NOT EXISTS service_cost_satang integer CHECK (service_cost_satang >= 0),
    ADD COLUMN IF NOT EXISTS refunded_satang integer NOT NULL DEFAULT 0 CHECK (refunded_satang >= 0);

CREATE TABLE public.topup_orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id),
    package_id text NOT NULL,
    amount_satang integer NOT NULL CHECK (amount_satang > 0),
    credits integer NOT NULL CHECK (credits > 0),
    membership_tier text NOT NULL CHECK (membership_tier IN ('free','pro','vvip')),
    gateway text NOT NULL CHECK (gateway IN ('slip2go','stripe')),
    context jsonb NOT NULL DEFAULT '{}',
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours'
);
ALTER TABLE public.topup_orders ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.topup_orders FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.topup_orders TO authenticated;
GRANT ALL ON public.topup_orders TO service_role;
CREATE POLICY topup_order_owner_read ON public.topup_orders FOR SELECT TO authenticated USING ((select auth.uid()) = user_id);
CREATE INDEX topup_orders_user_created ON public.topup_orders(user_id,created_at DESC);
ALTER TABLE public.payment_history ADD CONSTRAINT payment_history_order_fkey FOREIGN KEY(order_id) REFERENCES public.topup_orders(id);
CREATE UNIQUE INDEX payment_history_order_unique ON public.payment_history(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX payment_history_completed_created ON public.payment_history(created_at,user_id) WHERE status='completed';

CREATE TABLE public.premium_analysis_drafts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    token_hash text NOT NULL CHECK (token_hash ~ '^[0-9a-f]{64}$'),
    user_id uuid REFERENCES auth.users(id),
    input jsonb NOT NULL CHECK (jsonb_typeof(input)='object'),
    snapshot jsonb NOT NULL CHECK (jsonb_typeof(snapshot)='array' AND jsonb_array_length(snapshot) BETWEEN 1 AND 20),
    context jsonb NOT NULL DEFAULT '{}',
    is_test boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT now() + interval '24 hours',
    unlocked_at timestamptz,
    request_id uuid,
    credits_spent integer CHECK(credits_spent=30)
);
ALTER TABLE public.premium_analysis_drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.premium_analysis_drafts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.premium_analysis_drafts TO service_role;
CREATE INDEX premium_analysis_drafts_user_created ON public.premium_analysis_drafts(user_id,created_at DESC);
CREATE INDEX premium_analysis_drafts_expiry ON public.premium_analysis_drafts(expires_at) WHERE unlocked_at IS NULL;

-- Protect the newly added test flag without changing the existing balance guard.
CREATE FUNCTION public.guard_commerce_test_flag() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
    IF current_user NOT IN ('postgres','service_role') AND
        ((TG_OP='INSERT' AND NEW.is_test) OR (TG_OP='UPDATE' AND NEW.is_test IS DISTINCT FROM OLD.is_test)) THEN
        RAISE EXCEPTION 'Test flag is server managed';
    END IF;
    RETURN NEW;
END $$;
CREATE TRIGGER guard_commerce_test_flag BEFORE INSERT OR UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.guard_commerce_test_flag();
REVOKE ALL ON FUNCTION public.guard_commerce_test_flag() FROM PUBLIC,anon,authenticated;

CREATE FUNCTION public.complete_verified_topup(
    p_user_id uuid,p_order_id uuid,p_reference text,p_amount_satang integer,p_gateway text,
    p_is_test boolean DEFAULT false,p_slip jsonb DEFAULT '{}'
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
    v_order public.topup_orders%ROWTYPE;
    v_previous public.payment_history%ROWTYPE;
    v_profile public.user_profiles%ROWTYPE;
    v_id uuid;
    v_tier text;
    v_old_bypass text;
BEGIN
    IF p_user_id IS NULL OR p_order_id IS NULL OR p_reference IS NULL OR length(p_reference) NOT BETWEEN 1 AND 200 OR p_amount_satang <= 0 OR p_gateway NOT IN ('stripe','slip2go') THEN
        RAISE EXCEPTION 'Invalid verified payment';
    END IF;
    SELECT * INTO v_profile FROM public.user_profiles WHERE id=p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
    SELECT * INTO v_order FROM public.topup_orders WHERE id=p_order_id AND user_id=p_user_id AND gateway=p_gateway FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Order unavailable'; END IF;
    SELECT * INTO v_previous FROM public.payment_history WHERE session_id=p_reference OR order_id=p_order_id LIMIT 1;
    IF FOUND THEN
        IF v_previous.user_id IS DISTINCT FROM p_user_id OR v_previous.session_id IS DISTINCT FROM p_reference
            OR v_previous.order_id IS DISTINCT FROM p_order_id OR v_previous.status <> 'completed' THEN
            RAISE EXCEPTION 'Payment reference already used';
        END IF;
        RETURN jsonb_build_object('success',true,'already_processed',true,'transaction_id',v_previous.id,'credits',v_previous.credits,'tier',v_profile.tier);
    END IF;
    IF p_amount_satang IS DISTINCT FROM v_order.amount_satang THEN RAISE EXCEPTION 'Payment amount mismatch'; END IF;
    -- An already paid Stripe session can be fulfilled after the browser/order expires.
    IF p_gateway='slip2go' AND v_order.expires_at <= now() THEN RAISE EXCEPTION 'Order expired'; END IF;
    v_tier := CASE WHEN v_profile.tier='vvip' OR v_order.membership_tier='vvip' THEN 'vvip'
        WHEN v_profile.tier='pro' OR v_order.membership_tier='pro' THEN 'pro' ELSE 'free' END;
    INSERT INTO public.payment_history(session_id,user_id,amount,amount_satang,credits,status,order_id,gateway,package_id,context,is_test)
        VALUES(p_reference,p_user_id,v_order.amount_satang/100,v_order.amount_satang,v_order.credits,'completed',p_order_id,p_gateway,v_order.package_id,v_order.context,p_is_test OR v_profile.is_test OR coalesce(v_profile.role='admin',false)) RETURNING id INTO v_id;
    v_old_bypass := current_setting('app.bypass_credit_check',true);
    PERFORM set_config('app.bypass_credit_check','true',true);
    UPDATE public.user_profiles SET credits=coalesce(credits,0)+v_order.credits,tier=v_tier WHERE id=p_user_id;
    PERFORM set_config('app.bypass_credit_check',coalesce(v_old_bypass,''),true);
    INSERT INTO public.credit_transactions(user_id,amount,type,description)
        VALUES(p_user_id,v_order.credits,'earn','เติมเครดิต · '||p_gateway||' · '||v_id::text);
    IF p_gateway='slip2go' THEN
        INSERT INTO public.slips(trans_id,slip_ref,file_hash,sender_name,user_id,amount)
            VALUES(p_slip->>'trans_id',p_reference,p_slip->>'file_hash',p_slip->>'sender_name',p_user_id,v_order.amount_satang/100.0);
    END IF;
    INSERT INTO public.user_action_events(event_name,button_key,page_path,user_id,session_id,metadata)
        VALUES('submit','funnel.payment.completed','/topup',p_user_id,v_order.context->>'session_id',
            v_order.context||jsonb_build_object('transaction_id',v_id,'package_id',v_order.package_id,'amount_satang',v_order.amount_satang,'is_test',p_is_test OR v_profile.is_test OR coalesce(v_profile.role='admin',false),'server_verified',true));
    RETURN jsonb_build_object('success',true,'already_processed',false,'transaction_id',v_id,'credits',v_order.credits,'tier',v_tier);
END $$;
REVOKE ALL ON FUNCTION public.complete_verified_topup(uuid,uuid,text,integer,text,boolean,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_verified_topup(uuid,uuid,text,integer,text,boolean,jsonb) TO service_role;
GRANT SELECT,INSERT,UPDATE ON public.payment_history,public.user_profiles,public.credit_transactions,public.slips,public.user_action_events TO service_role;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- Retire unverified, publicly callable money grants. Existing reward functions run
-- as their owner and remain able to call these routines internally.
DO $$ DECLARE f record; BEGIN
    FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname='public' AND p.proname IN ('add_credits_v2','add_credits_v3','increment_credits') LOOP
        EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.signature);
    END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.deduct_credits(amount integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE
    v_user uuid := auth.uid();
    v_profile public.user_profiles%ROWTYPE;
    v_welcome integer;
    v_take integer;
    v_old_bypass text;
BEGIN
    IF v_user IS NULL OR amount IS NULL OR amount <= 0 THEN RAISE EXCEPTION 'Positive amount and authenticated user required'; END IF;
    SELECT * INTO v_profile FROM public.user_profiles WHERE id=v_user FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
    v_welcome := CASE WHEN v_profile.welcome_credits_granted_at+interval '30 days'>now() THEN coalesce(v_profile.welcome_credits,0) ELSE 0 END;
    IF coalesce(v_profile.credits,0)+v_welcome < amount THEN RAISE EXCEPTION 'Insufficient credits'; END IF;
    v_take := least(v_welcome,amount);
    v_old_bypass := current_setting('app.bypass_credit_check',true);
    PERFORM set_config('app.bypass_credit_check','true',true);
    UPDATE public.user_profiles SET credits=coalesce(credits,0)-(amount-v_take),welcome_credits=v_welcome-v_take WHERE id=v_user;
    PERFORM set_config('app.bypass_credit_check',coalesce(v_old_bypass,''),true);
    IF coalesce(v_profile.welcome_credits,0)>0 AND v_welcome=0 THEN
        INSERT INTO public.credit_transactions(user_id,amount,type,description) VALUES(v_user,-v_profile.welcome_credits,'expire','Welcome Bonus หมดอายุ (30 วัน)');
    END IF;
    INSERT INTO public.credit_transactions(user_id,amount,type,description) VALUES(v_user,-amount,'spend','ใช้บริการผ่านเครดิต');
END $$;
REVOKE ALL ON FUNCTION public.deduct_credits(integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.deduct_credits(integer) TO authenticated;

CREATE FUNCTION public.unlock_premium_analysis(p_user_id uuid,p_draft_id uuid,p_token_hash text,p_request_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
    v_profile public.user_profiles%ROWTYPE;
    v_draft public.premium_analysis_drafts%ROWTYPE;
    v_welcome integer;
    v_take integer;
    v_old_bypass text;
    v_history uuid;
BEGIN
    IF p_user_id IS NULL OR p_request_id IS NULL THEN RAISE EXCEPTION 'Invalid unlock request'; END IF;
    SELECT * INTO v_profile FROM public.user_profiles WHERE id=p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
    SELECT * INTO v_draft FROM public.premium_analysis_drafts WHERE id=p_draft_id AND token_hash=p_token_hash FOR UPDATE;
    IF NOT FOUND OR (v_draft.user_id IS NOT NULL AND v_draft.user_id<>p_user_id) THEN RETURN jsonb_build_object('status','not_found'); END IF;
    v_welcome := CASE WHEN v_profile.welcome_credits_granted_at+interval '30 days'>now() THEN coalesce(v_profile.welcome_credits,0) ELSE 0 END;
    IF v_draft.unlocked_at IS NOT NULL THEN
        RETURN jsonb_build_object('status','already_unlocked','results',v_draft.snapshot,'remaining_credits',coalesce(v_profile.credits,0)+v_welcome);
    END IF;
    IF v_draft.expires_at<=now() THEN RETURN jsonb_build_object('status','expired'); END IF;
    IF jsonb_array_length(v_draft.snapshot)<=3 THEN RETURN jsonb_build_object('status','too_few_results'); END IF;
    IF coalesce(v_profile.tier,'free') NOT IN ('pro','vvip') THEN RETURN jsonb_build_object('status','membership_required'); END IF;
    IF coalesce(v_profile.credits,0)+v_welcome<30 THEN RETURN jsonb_build_object('status','insufficient_credits','remaining_credits',coalesce(v_profile.credits,0)+v_welcome); END IF;
    v_take := least(v_welcome,30);
    v_old_bypass := current_setting('app.bypass_credit_check',true);
    PERFORM set_config('app.bypass_credit_check','true',true);
    UPDATE public.user_profiles SET credits=coalesce(credits,0)-(30-v_take),welcome_credits=v_welcome-v_take WHERE id=p_user_id;
    PERFORM set_config('app.bypass_credit_check',coalesce(v_old_bypass,''),true);
    UPDATE public.premium_analysis_drafts SET user_id=p_user_id,unlocked_at=now(),request_id=p_request_id,credits_spent=30 WHERE id=p_draft_id;
    INSERT INTO public.analysis_history(user_id,type,input_data,result_data)
        VALUES(p_user_id,'premium_analysis',v_draft.input||jsonb_build_object('draftId',p_draft_id),v_draft.snapshot) RETURNING id INTO v_history;
    INSERT INTO public.credit_transactions(user_id,amount,type,description)
        VALUES(p_user_id,-30,'spend','คัดชื่อเฉพาะบุคคล · '||p_draft_id::text);
    IF coalesce(v_profile.welcome_credits,0)>0 AND v_welcome=0 THEN
        INSERT INTO public.credit_transactions(user_id,amount,type,description) VALUES(p_user_id,-v_profile.welcome_credits,'expire','Welcome Bonus หมดอายุ (30 วัน)');
    END IF;
    INSERT INTO public.user_action_events(event_name,button_key,page_path,user_id,session_id,metadata)
        VALUES('submit','funnel.naming.unlock_success','/premium-analysis',p_user_id,v_draft.context->>'session_id',v_draft.context||jsonb_build_object('draft_id',p_draft_id,'is_test',v_draft.is_test OR v_profile.is_test OR coalesce(v_profile.role='admin',false),'server_verified',true));
    RETURN jsonb_build_object('status','unlocked','results',v_draft.snapshot,'history_id',v_history,'remaining_credits',coalesce(v_profile.credits,0)+v_welcome-30);
END $$;
REVOKE ALL ON FUNCTION public.unlock_premium_analysis(uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.unlock_premium_analysis(uuid,uuid,text,uuid) TO service_role;
GRANT SELECT,INSERT ON public.analysis_history TO service_role;

CREATE FUNCTION public.admin_commerce_metrics(p_from date,p_to date) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_result jsonb;
BEGIN
    IF p_from IS NULL OR p_to IS NULL OR p_from>p_to OR p_to-p_from>90 THEN RAISE EXCEPTION 'Invalid date range'; END IF;
    WITH customers AS (
        SELECT * FROM public.user_profiles WHERE coalesce(role,'user')<>'admin' AND NOT is_test
    ), payments AS (
        SELECT p.*,coalesce(p.amount_satang,p.amount*100) AS gross_satang FROM public.payment_history p JOIN customers c ON c.id=p.user_id
        WHERE p.status='completed' AND NOT p.is_test
    ), period_payments AS (
        SELECT * FROM payments WHERE (created_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN p_from AND p_to
    ), events AS (
        SELECT e.* FROM public.user_action_events e LEFT JOIN public.user_profiles p ON p.id=e.user_id
        WHERE (e.created_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN p_from AND p_to
        AND coalesce(p.role,'user')<>'admin' AND NOT coalesce(p.is_test,false) AND coalesce(e.metadata->>'is_test','false')<>'true'
    ), cohort AS (
        SELECT c.id,c.created_at,(SELECT min(p.created_at) FROM payments p WHERE p.user_id=c.id) AS first_paid_at FROM customers c
        WHERE (c.created_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN p_from AND p_to AND c.created_at<=now()-interval '7 days'
    )
    SELECT jsonb_build_object(
        'stats',jsonb_build_object(
            'totalUsers',(SELECT count(*) FROM customers),
            'totalCredits',(SELECT coalesce(sum(coalesce(credits,0)+CASE WHEN welcome_credits_granted_at+interval '30 days'>now() THEN coalesce(welcome_credits,0) ELSE 0 END),0) FROM customers),
            'totalSlips',(SELECT count(*) FROM payments),'totalRevenue',(SELECT coalesce(sum(gross_satang-refunded_satang),0)/100.0 FROM payments)
        ),
        'summary',jsonb_build_object(
            'signups',(SELECT count(*) FROM customers WHERE (created_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN p_from AND p_to),
            'buyers',(SELECT count(DISTINCT user_id) FROM period_payments),
            'firstBuyers',(SELECT count(DISTINCT p.user_id) FROM period_payments p WHERE NOT EXISTS(SELECT 1 FROM payments earlier WHERE earlier.user_id=p.user_id AND (earlier.created_at,earlier.id)<(p.created_at,p.id))),
            'premiumBuyers',(SELECT count(DISTINCT user_id) FROM period_payments WHERE package_id IN ('tier_pro','tier_whale')),
            'transactions',(SELECT count(*) FROM period_payments),
            'grossRevenue',(SELECT coalesce(sum(gross_satang),0)/100.0 FROM period_payments),
            'refunds',(SELECT coalesce(sum(refunded_satang),0)/100.0 FROM period_payments),
            'missingCosts',(SELECT count(*) FROM period_payments WHERE gateway_fee_satang IS NULL OR service_cost_satang IS NULL),
            'netRevenue',(SELECT CASE WHEN count(*) FILTER(WHERE gateway_fee_satang IS NULL OR service_cost_satang IS NULL)>0 THEN NULL ELSE coalesce(sum(gross_satang-refunded_satang-gateway_fee_satang-service_cost_satang),0)/100.0 END FROM period_payments),
            'maturedSignups',(SELECT count(*) FROM cohort),
            'paidWithin7Days',(SELECT count(*) FROM cohort WHERE first_paid_at>=created_at AND first_paid_at<created_at+interval '7 days')
        ),
        'segments',(SELECT jsonb_agg(row_data) FROM (
            SELECT jsonb_build_object('segment',s.segment,
                'offerSessions',(SELECT count(DISTINCT e.session_id) FROM events e WHERE e.button_key='funnel.naming.offer_view' AND coalesce(e.metadata->>'segment','unknown')=s.segment),
                'previewSessions',(SELECT count(DISTINCT e.session_id) FROM events e WHERE e.button_key='funnel.naming.preview_success' AND e.metadata->>'server_verified'='true' AND coalesce(e.metadata->>'segment','unknown')=s.segment),
                'checkoutSessions',(SELECT count(DISTINCT e.session_id) FROM events e WHERE e.button_key='funnel.payment.begin_checkout' AND coalesce(e.metadata->>'segment','unknown')=s.segment),
                'buyers',(SELECT count(DISTINCT p.user_id) FROM period_payments p WHERE coalesce(p.context->>'segment','unknown')=s.segment),
                'grossRevenue',(SELECT coalesce(sum(p.gross_satang),0)/100.0 FROM period_payments p WHERE coalesce(p.context->>'segment','unknown')=s.segment),
                'unlockedSets',(SELECT count(*) FROM public.premium_analysis_drafts d JOIN customers c ON c.id=d.user_id WHERE NOT d.is_test AND (d.unlocked_at AT TIME ZONE 'Asia/Bangkok')::date BETWEEN p_from AND p_to AND coalesce(d.context->>'segment','unknown')=s.segment)
            ) AS row_data FROM (VALUES('baby'),('rename'),('unknown'))s(segment)
        )x),
        'sources',(SELECT coalesce(jsonb_agg(x),'[]') FROM (
            SELECT coalesce(context->>'traffic_source','unknown') AS source,count(DISTINCT user_id) AS buyers,sum(gross_satang)/100.0 AS revenue FROM period_payments GROUP BY 1 ORDER BY revenue DESC
        )x),
        'payments',(SELECT coalesce(jsonb_agg(x),'[]') FROM (
            SELECT id,created_at,package_id,gross_satang,gateway_fee_satang,service_cost_satang,refunded_satang FROM period_payments ORDER BY created_at DESC LIMIT 30
        )x)
    ) INTO v_result;
    RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.admin_commerce_metrics(date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_commerce_metrics(date,date) TO service_role;

-- Summaries are aggregated in Postgres, rather than truncated by REST row limits.
CREATE FUNCTION public.admin_event_analytics(p_type text,p_from timestamptz,p_limit integer DEFAULT 20)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE v_result jsonb;
BEGIN
    IF p_type='summary' THEN
        SELECT jsonb_build_object('totalEvents',count(*),'uniqueUsers',count(DISTINCT user_id),'uniqueSessions',count(DISTINCT session_id),
            'topPage',coalesce((SELECT page_path FROM public.user_action_events WHERE created_at>=p_from GROUP BY page_path ORDER BY count(*) DESC LIMIT 1),'-')) INTO v_result
        FROM public.user_action_events WHERE created_at>=p_from;
    ELSIF p_type='top-buttons' THEN
        SELECT coalesce(jsonb_agg(x),'[]') INTO v_result FROM (
            SELECT button_key,min(page_path) AS page_path,count(*) AS clicks,count(DISTINCT user_id) AS unique_users FROM public.user_action_events WHERE created_at>=p_from GROUP BY button_key ORDER BY clicks DESC LIMIT least(greatest(p_limit,1),100)
        )x;
    ELSIF p_type='daily-trend' THEN
        SELECT coalesce(jsonb_agg(x),'[]') INTO v_result FROM (
            SELECT (created_at AT TIME ZONE 'Asia/Bangkok')::date AS date,count(*) AS clicks,count(DISTINCT user_id) AS unique_users FROM public.user_action_events WHERE created_at>=p_from GROUP BY 1 ORDER BY 1
        )x;
    ELSE RAISE EXCEPTION 'Unsupported analytics type'; END IF;
    RETURN v_result;
END $$;
REVOKE ALL ON FUNCTION public.admin_event_analytics(text,timestamptz,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.admin_event_analytics(text,timestamptz,integer) TO service_role;

-- AI services debit only after a valid result is ready. A lost response can be
-- retried with the same request ID, returning the saved result without a new debit.
CREATE TABLE public.paid_service_results (
    user_id uuid NOT NULL REFERENCES auth.users(id),
    request_id uuid NOT NULL,
    service_key text NOT NULL CHECK(service_key IN ('aura','palm')),
    input_hash text NOT NULL CHECK(input_hash ~ '^[0-9a-f]{64}$'),
    result jsonb NOT NULL,
    credits_spent integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(user_id,request_id)
);
ALTER TABLE public.paid_service_results ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.paid_service_results FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.paid_service_results TO service_role;

CREATE FUNCTION public.complete_paid_service(p_user_id uuid,p_request_id uuid,p_service_key text,p_input_hash text,p_result jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
    v_profile public.user_profiles%ROWTYPE;
    v_previous public.paid_service_results%ROWTYPE;
    v_cost integer;
    v_welcome integer;
    v_take integer;
    v_old_bypass text;
BEGIN
    v_cost := CASE p_service_key WHEN 'aura' THEN 10 WHEN 'palm' THEN 20 ELSE NULL END;
    IF p_user_id IS NULL OR p_request_id IS NULL OR v_cost IS NULL OR p_input_hash IS NULL OR p_input_hash!~'^[0-9a-f]{64}$'
        OR p_result IS NULL OR jsonb_typeof(p_result)<>'object' OR octet_length(p_result::text)>10000000 THEN RAISE EXCEPTION 'Invalid service result'; END IF;
    SELECT * INTO v_profile FROM public.user_profiles WHERE id=p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
    v_welcome := CASE WHEN v_profile.welcome_credits_granted_at+interval '30 days'>now() THEN coalesce(v_profile.welcome_credits,0) ELSE 0 END;
    SELECT * INTO v_previous FROM public.paid_service_results WHERE user_id=p_user_id AND request_id=p_request_id;
    IF FOUND THEN
        IF v_previous.service_key<>p_service_key OR v_previous.input_hash<>p_input_hash THEN RAISE EXCEPTION 'Request ID already used'; END IF;
        RETURN jsonb_build_object('status','already_completed','result',v_previous.result,'remaining_credits',coalesce(v_profile.credits,0)+v_welcome);
    END IF;
    IF coalesce(v_profile.credits,0)+v_welcome<v_cost THEN RETURN jsonb_build_object('status','insufficient_credits'); END IF;
    v_take := least(v_welcome,v_cost);
    v_old_bypass := current_setting('app.bypass_credit_check',true);
    PERFORM set_config('app.bypass_credit_check','true',true);
    UPDATE public.user_profiles SET credits=coalesce(credits,0)-(v_cost-v_take),welcome_credits=v_welcome-v_take WHERE id=p_user_id;
    PERFORM set_config('app.bypass_credit_check',coalesce(v_old_bypass,''),true);
    INSERT INTO public.paid_service_results(user_id,request_id,service_key,input_hash,result,credits_spent) VALUES(p_user_id,p_request_id,p_service_key,p_input_hash,p_result,v_cost);
    INSERT INTO public.credit_transactions(user_id,amount,type,description) VALUES(p_user_id,-v_cost,'spend','วิเคราะห์ '||p_service_key||' · '||p_request_id::text);
    IF coalesce(v_profile.welcome_credits,0)>0 AND v_welcome=0 THEN
        INSERT INTO public.credit_transactions(user_id,amount,type,description) VALUES(p_user_id,-v_profile.welcome_credits,'expire','Welcome Bonus หมดอายุ (30 วัน)');
    END IF;
    RETURN jsonb_build_object('status','completed','result',p_result,'remaining_credits',coalesce(v_profile.credits,0)+v_welcome-v_cost);
END $$;
REVOKE ALL ON FUNCTION public.complete_paid_service(uuid,uuid,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_paid_service(uuid,uuid,text,text,jsonb) TO service_role;

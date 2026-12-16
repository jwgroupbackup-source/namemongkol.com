-- Keep the existing VVIP-only 30-credit service. Generate on the server first;
-- persist access, history, source-of-credit ledger and debit in one transaction.
ALTER TABLE public.credit_transactions ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}';

CREATE OR REPLACE FUNCTION public.complete_legacy_premium_analysis(
    p_user_id uuid, p_request_id uuid, p_input_hash text, p_input jsonb, p_snapshot jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
    v_profile public.user_profiles%ROWTYPE;
    v_previous public.premium_analysis_drafts%ROWTYPE;
    v_welcome integer;
    v_take integer;
    v_old_bypass text;
    v_metadata jsonb;
BEGIN
    IF p_user_id IS NULL OR p_request_id IS NULL OR p_input_hash IS NULL
        OR p_input_hash !~ '^[0-9a-f]{64}$' OR jsonb_typeof(p_input) IS DISTINCT FROM 'object'
        OR jsonb_typeof(p_snapshot) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid analysis request';
    END IF;
    IF jsonb_array_length(p_snapshot) NOT BETWEEN 1 AND 20 THEN RAISE EXCEPTION 'Invalid result count'; END IF;
    SELECT * INTO v_profile FROM public.user_profiles WHERE id=p_user_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Profile unavailable'; END IF;
    v_welcome := CASE WHEN v_profile.welcome_credits_granted_at + interval '30 days' > now()
        THEN coalesce(v_profile.welcome_credits,0) ELSE 0 END;
    SELECT * INTO v_previous FROM public.premium_analysis_drafts WHERE id=p_request_id FOR UPDATE;
    IF FOUND THEN
        IF v_previous.user_id IS DISTINCT FROM p_user_id THEN RETURN jsonb_build_object('status','not_found'); END IF;
        IF v_previous.context->>'flow' IS DISTINCT FROM 'legacy_vvip_v1'
            OR v_previous.context->>'input_hash' IS DISTINCT FROM p_input_hash
            OR v_previous.input IS DISTINCT FROM p_input THEN RETURN jsonb_build_object('status','conflict'); END IF;
        IF v_previous.unlocked_at IS NULL THEN RETURN jsonb_build_object('status','conflict'); END IF;
        RETURN jsonb_build_object('status','already_completed','input',v_previous.input,'results',v_previous.snapshot,
            'remaining_credits',coalesce(v_profile.credits,0)+v_welcome);
    END IF;
    IF coalesce(v_profile.tier,'free') <> 'vvip' THEN RETURN jsonb_build_object('status','membership_required'); END IF;
    IF coalesce(v_profile.credits,0)+v_welcome<30 THEN RETURN jsonb_build_object('status','insufficient_credits'); END IF;
    v_take := least(v_welcome,30);
    v_metadata := jsonb_build_object('service','legacy_premium_analysis','request_id',p_request_id,
        'welcome_credits_spent',v_take,'purchased_credits_spent',30-v_take,'server_verified',true);

    INSERT INTO public.premium_analysis_drafts(id,token_hash,user_id,input,snapshot,context,is_test,unlocked_at,request_id,credits_spent)
        VALUES(p_request_id,p_input_hash,p_user_id,p_input,p_snapshot,
            jsonb_build_object('flow','legacy_vvip_v1','input_hash',p_input_hash),
            coalesce(v_profile.is_test,false) OR coalesce(v_profile.role='admin',false),now(),p_request_id,30);
    INSERT INTO public.analysis_history(user_id,type,input_data,result_data)
        VALUES(p_user_id,'premium_analysis',p_input || jsonb_build_object('draftId',p_request_id),p_snapshot);
    v_old_bypass := current_setting('app.bypass_credit_check',true);
    PERFORM set_config('app.bypass_credit_check','true',true);
    UPDATE public.user_profiles SET credits=coalesce(credits,0)-(30-v_take),welcome_credits=v_welcome-v_take WHERE id=p_user_id;
    PERFORM set_config('app.bypass_credit_check',coalesce(v_old_bypass,''),true);
    INSERT INTO public.credit_transactions(user_id,amount,type,description,metadata)
        VALUES(p_user_id,-30,'spend','วิเคราะห์ชื่อมงคลขั้นสูง · '||p_request_id::text,v_metadata);
    IF coalesce(v_profile.welcome_credits,0)>0 AND v_welcome=0 THEN
        INSERT INTO public.credit_transactions(user_id,amount,type,description,metadata)
            VALUES(p_user_id,-v_profile.welcome_credits,'expire','Welcome Bonus หมดอายุ (30 วัน)',
                jsonb_build_object('request_id',p_request_id,'server_verified',true));
    END IF;
    INSERT INTO public.user_action_events(event_name,button_key,page_path,user_id,metadata)
        VALUES('submit','premiumAnalysis.credit.spend_success','/premium-analysis',p_user_id,
            v_metadata || jsonb_build_object('is_test',coalesce(v_profile.is_test,false) OR coalesce(v_profile.role='admin',false)));
    RETURN jsonb_build_object('status','completed','input',p_input,'results',p_snapshot,
        'remaining_credits',coalesce(v_profile.credits,0)+v_welcome-30);
END $$;
REVOKE ALL ON FUNCTION public.complete_legacy_premium_analysis(uuid,uuid,text,jsonb,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.complete_legacy_premium_analysis(uuid,uuid,text,jsonb,jsonb) TO service_role;

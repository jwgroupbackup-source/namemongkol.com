-- Local candidate only. Not a migration for the shared project.
-- A stable request ID survives retries. The row lock covers the price/balance
-- check, receipt and debit. A failed debit rolls the receipt back too.
CREATE TABLE public.search_unlock_receipts (
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    request_id uuid NOT NULL,
    expected_balance integer NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, request_id)
);
ALTER TABLE public.search_unlock_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.search_unlock_receipts FROM public, anon, authenticated;

CREATE FUNCTION public.confirm_search_unlock(p_request_id uuid, p_expected_balance integer)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor uuid := auth.uid();
    balance integer;
    previous integer;
BEGIN
    IF actor IS NULL OR p_request_id IS NULL OR p_expected_balance IS NULL THEN
        RAISE EXCEPTION 'Missing purchase information';
    END IF;
    SELECT coalesce(credits,0) + CASE WHEN welcome_credits_granted_at + interval '30 days' > now()
         THEN greatest(0,coalesce(welcome_credits,0)) ELSE 0 END
      INTO balance FROM public.user_profiles WHERE id=actor FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Missing profile'; END IF;

    SELECT expected_balance INTO previous FROM public.search_unlock_receipts
      WHERE user_id=actor AND request_id=p_request_id;
    IF FOUND THEN
        RETURN CASE WHEN previous=p_expected_balance THEN 'already_completed' ELSE 'request_conflict' END;
    END IF;
    IF balance <> p_expected_balance THEN RETURN 'balance_changed'; END IF;
    IF balance < 10 THEN RETURN 'insufficient_credits'; END IF;
    INSERT INTO public.search_unlock_receipts(user_id,request_id,expected_balance)
      VALUES(actor,p_request_id,p_expected_balance);
    PERFORM public.deduct_credits(10);
    RETURN 'completed';
END $$;
REVOKE ALL ON FUNCTION public.confirm_search_unlock(uuid,integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_search_unlock(uuid,integer) TO authenticated;

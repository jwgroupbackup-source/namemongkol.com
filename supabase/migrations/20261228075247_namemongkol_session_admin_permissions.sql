-- Applies to authenticated admins on all sites sharing this project.
-- Existing member policies and service-only report grants are unchanged.
CREATE POLICY nm_session_admin_read_reviews ON public.reviews
FOR SELECT TO authenticated
USING (
    (SELECT auth.uid()) IS NOT NULL
    AND coalesce((SELECT auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
    AND (SELECT public.get_my_role()) = 'admin'
);

CREATE POLICY nm_session_admin_update_reviews ON public.reviews
FOR UPDATE TO authenticated
USING (
    (SELECT auth.uid()) IS NOT NULL
    AND coalesce((SELECT auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
    AND (SELECT public.get_my_role()) = 'admin'
)
WITH CHECK (
    (SELECT auth.uid()) IS NOT NULL
    AND coalesce((SELECT auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
    AND (SELECT public.get_my_role()) = 'admin'
);

CREATE POLICY nm_session_admin_read_slips ON public.slips
FOR SELECT TO authenticated
USING (
    (SELECT auth.uid()) IS NOT NULL
    AND coalesce((SELECT auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
    AND (SELECT public.get_my_role()) = 'admin'
);

CREATE POLICY nm_session_admin_delete_premium_names ON public.premium_names
FOR DELETE TO authenticated
USING (
    (SELECT auth.uid()) IS NOT NULL
    AND coalesce((SELECT auth.jwt() ->> 'is_anonymous'), 'false') = 'false'
    AND (SELECT public.get_my_role()) = 'admin'
);

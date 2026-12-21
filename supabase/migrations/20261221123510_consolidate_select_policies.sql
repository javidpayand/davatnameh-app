-- Consolidate equivalent permissive SELECT policies without changing access semantics.
DROP POLICY IF EXISTS activity_logs_select_own ON public.activity_logs;
DROP POLICY IF EXISTS activity_logs_super_admin_select ON public.activity_logs;
CREATE POLICY activity_logs_select_own_or_super_admin
  ON public.activity_logs
  FOR SELECT
  TO authenticated
  USING (
    actor_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.user_roles AS r
      WHERE r.user_id = (SELECT auth.uid())
        AND r.role = 'super_admin'
    )
  );

-- user_permissions_select_self already includes the super_admin condition.
DROP POLICY IF EXISTS user_permissions_super_admin_select ON public.user_permissions;

drop policy if exists user_permissions_select_self on public.user_permissions;
create policy user_permissions_select_self on public.user_permissions for select to authenticated using (
  user_id = (select auth.uid())
  or exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'super_admin')
);
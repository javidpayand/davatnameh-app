create or replace function private.has_app_permission(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'super_admin'
    ) then true
    else coalesce((
      select p.is_allowed
      from public.user_permissions p
      where p.user_id = (select auth.uid())
        and p.permission_code = p_code
    ), true)
  end;
$$;
revoke all on function private.has_app_permission(text) from public;
grant usage on schema private to authenticated;
grant execute on function private.has_app_permission(text) to authenticated;

-- Invitation list / dashboard / editor / card access
drop policy if exists invitations_section_select on public.invitations;
create policy invitations_section_select on public.invitations
as restrictive for select to authenticated
using (
  private.has_app_permission('dashboard')
  or private.has_app_permission('workspace')
  or private.has_app_permission('card')
  or private.has_app_permission('rsvp')
);
drop policy if exists invitations_workspace_insert on public.invitations;
create policy invitations_workspace_insert on public.invitations
as restrictive for insert to authenticated
with check (private.has_app_permission('workspace'));
drop policy if exists invitations_workspace_update on public.invitations;
create policy invitations_workspace_update on public.invitations
as restrictive for update to authenticated
using (private.has_app_permission('workspace'))
with check (private.has_app_permission('workspace'));
drop policy if exists invitations_workspace_delete on public.invitations;
create policy invitations_workspace_delete on public.invitations
as restrictive for delete to authenticated
using (private.has_app_permission('workspace'));

-- Design JSON can only be changed by accounts allowed into the workspace.
drop policy if exists designs_section_select on public.invitation_designs;
create policy designs_section_select on public.invitation_designs
as restrictive for select to authenticated
using (
  private.has_app_permission('dashboard')
  or private.has_app_permission('workspace')
  or private.has_app_permission('card')
);
drop policy if exists designs_workspace_insert on public.invitation_designs;
create policy designs_workspace_insert on public.invitation_designs
as restrictive for insert to authenticated
with check (private.has_app_permission('workspace'));
drop policy if exists designs_workspace_update on public.invitation_designs;
create policy designs_workspace_update on public.invitation_designs
as restrictive for update to authenticated
using (private.has_app_permission('workspace'))
with check (private.has_app_permission('workspace'));
drop policy if exists designs_workspace_delete on public.invitation_designs;
create policy designs_workspace_delete on public.invitation_designs
as restrictive for delete to authenticated
using (private.has_app_permission('workspace'));

-- Public-link administration is part of the editor/publish workflow.
drop policy if exists links_workspace_insert on public.invitation_links;
create policy links_workspace_insert on public.invitation_links
as restrictive for insert to authenticated
with check (private.has_app_permission('workspace'));
drop policy if exists links_workspace_update on public.invitation_links;
create policy links_workspace_update on public.invitation_links
as restrictive for update to authenticated
using (private.has_app_permission('workspace'))
with check (private.has_app_permission('workspace'));
drop policy if exists links_workspace_delete on public.invitation_links;
create policy links_workspace_delete on public.invitation_links
as restrictive for delete to authenticated
using (private.has_app_permission('workspace'));
drop policy if exists links_section_select on public.invitation_links;
create policy links_section_select on public.invitation_links
as restrictive for select to authenticated
using (private.has_app_permission('workspace') or private.has_app_permission('card'));

-- RSVP and guest-management data is controlled independently.
drop policy if exists guests_rsvp_select on public.invitation_guests;
create policy guests_rsvp_select on public.invitation_guests
as restrictive for select to authenticated using (private.has_app_permission('rsvp'));
drop policy if exists guests_rsvp_insert on public.invitation_guests;
create policy guests_rsvp_insert on public.invitation_guests
as restrictive for insert to authenticated with check (private.has_app_permission('rsvp'));
drop policy if exists guests_rsvp_update on public.invitation_guests;
create policy guests_rsvp_update on public.invitation_guests
as restrictive for update to authenticated using (private.has_app_permission('rsvp')) with check (private.has_app_permission('rsvp'));
drop policy if exists guests_rsvp_delete on public.invitation_guests;
create policy guests_rsvp_delete on public.invitation_guests
as restrictive for delete to authenticated using (private.has_app_permission('rsvp'));

drop policy if exists recipients_rsvp_select on public.invitation_recipients;
create policy recipients_rsvp_select on public.invitation_recipients
as restrictive for select to authenticated using (private.has_app_permission('rsvp'));
drop policy if exists recipients_rsvp_insert on public.invitation_recipients;
create policy recipients_rsvp_insert on public.invitation_recipients
as restrictive for insert to authenticated with check (private.has_app_permission('rsvp'));
drop policy if exists recipients_rsvp_update on public.invitation_recipients;
create policy recipients_rsvp_update on public.invitation_recipients
as restrictive for update to authenticated using (private.has_app_permission('rsvp')) with check (private.has_app_permission('rsvp'));
drop policy if exists recipients_rsvp_delete on public.invitation_recipients;
create policy recipients_rsvp_delete on public.invitation_recipients
as restrictive for delete to authenticated using (private.has_app_permission('rsvp'));

drop policy if exists rsvps_rsvp_select on public.invitation_rsvps;
create policy rsvps_rsvp_select on public.invitation_rsvps
as restrictive for select to authenticated using (private.has_app_permission('rsvp'));
drop policy if exists rsvps_rsvp_insert on public.invitation_rsvps;
create policy rsvps_rsvp_insert on public.invitation_rsvps
as restrictive for insert to authenticated with check (private.has_app_permission('rsvp'));

-- Private uploaded media remains owner/org-scoped and also needs workspace permission.
drop policy if exists media_workspace_access on public.invitation_media;
create policy media_workspace_access on public.invitation_media
as restrictive for all to authenticated
using (private.has_app_permission('workspace'))
with check (private.has_app_permission('workspace'));

-- Template library and categories are system-level configuration, not manager powers.
drop policy if exists templates_admin_insert on public.invitation_templates;
drop policy if exists templates_admin_update on public.invitation_templates;
drop policy if exists templates_admin_delete on public.invitation_templates;
drop policy if exists templates_read_active_or_admin on public.invitation_templates;
create policy templates_super_admin_insert on public.invitation_templates
for insert to authenticated
with check (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));
create policy templates_super_admin_update on public.invitation_templates
for update to authenticated
using (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'))
with check (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));
create policy templates_super_admin_delete on public.invitation_templates
for delete to authenticated
using (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));
create policy templates_read_active_or_super_admin on public.invitation_templates
for select to anon, authenticated
using (is_active or exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));

drop policy if exists template_categories_admin_insert on public.template_categories;
drop policy if exists template_categories_admin_update on public.template_categories;
drop policy if exists template_categories_admin_delete on public.template_categories;
drop policy if exists template_categories_read_active_or_admin on public.template_categories;
create policy template_categories_super_admin_insert on public.template_categories
for insert to authenticated
with check (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));
create policy template_categories_super_admin_update on public.template_categories
for update to authenticated
using (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'))
with check (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));
create policy template_categories_super_admin_delete on public.template_categories
for delete to authenticated
using (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));
create policy template_categories_read_active_or_super_admin on public.template_categories
for select to anon, authenticated
using (is_active or exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));

-- Super admin can inspect the complete audit trail; ordinary users see their own entries only.
drop policy if exists activity_logs_super_admin_select on public.activity_logs;
create policy activity_logs_super_admin_select on public.activity_logs
for select to authenticated
using (exists (select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='super_admin'));

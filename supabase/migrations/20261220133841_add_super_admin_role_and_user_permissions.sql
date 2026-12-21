alter table public.user_roles drop constraint if exists user_roles_role_check;
alter table public.user_roles add constraint user_roles_role_check check (role = any (array['user'::text,'admin'::text,'super_admin'::text]));

create table if not exists public.user_permissions (
  user_id uuid not null references auth.users(id) on delete cascade,
  permission_code text not null,
  is_allowed boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  primary key (user_id, permission_code),
  constraint user_permissions_code_check check (permission_code = any (array[
    'dashboard','workspace','card','rsvp','templates','reports','media','user_management','system_settings'
  ]))
);
alter table public.user_permissions enable row level security;
drop policy if exists user_permissions_super_admin_select on public.user_permissions;
drop policy if exists user_permissions_super_admin_insert on public.user_permissions;
drop policy if exists user_permissions_super_admin_update on public.user_permissions;
drop policy if exists user_permissions_super_admin_delete on public.user_permissions;
create policy user_permissions_super_admin_select on public.user_permissions for select to authenticated using (
  exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'super_admin')
);
create policy user_permissions_super_admin_insert on public.user_permissions for insert to authenticated with check (
  exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'super_admin')
);
create policy user_permissions_super_admin_update on public.user_permissions for update to authenticated using (
  exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'super_admin')
) with check (
  exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'super_admin')
);
create policy user_permissions_super_admin_delete on public.user_permissions for delete to authenticated using (
  exists (select 1 from public.user_roles r where r.user_id = (select auth.uid()) and r.role = 'super_admin')
);

-- One-time super-admin account provisioning intentionally omitted from the public migration history.
-- Assign the super_admin role to the verified administrator through a private, controlled provisioning procedure.
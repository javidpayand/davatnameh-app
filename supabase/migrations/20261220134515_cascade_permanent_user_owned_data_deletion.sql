alter table public.invitations drop constraint if exists invitations_owner_id_fkey;
alter table public.invitations add constraint invitations_owner_id_fkey
  foreign key (owner_id) references auth.users(id) on delete cascade;

alter table public.organizations drop constraint if exists organizations_owner_id_fkey;
alter table public.organizations add constraint organizations_owner_id_fkey
  foreign key (owner_id) references auth.users(id) on delete cascade;
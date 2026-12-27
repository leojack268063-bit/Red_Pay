create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where user_id = auth.uid()
      and role = 'owner'
      and active = true
  );
$$;

alter table public.admin_users enable row level security;
alter table public.bank_accounts enable row level security;
alter table public.app_settings enable row level security;

drop policy if exists "Users read own admin access" on public.admin_users;
create policy "Users read own admin access"
  on public.admin_users
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Admins manage bank accounts" on public.bank_accounts;
drop policy if exists "Owners manage bank accounts" on public.bank_accounts;
create policy "Owners manage bank accounts"
  on public.bank_accounts
  for all
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "Owners manage app settings" on public.app_settings;
create policy "Owners manage app settings"
  on public.app_settings
  for all
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "Owners manage admin users" on public.admin_users;
create policy "Owners manage admin users"
  on public.admin_users
  for all
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

create extension if not exists "pgcrypto";

alter table public.profiles
  add column if not exists membership_level text not null default 'starter',
  add column if not exists is_verified boolean not null default false;

create table if not exists public.wallets (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  promotional_balance numeric(14,2) not null default 35000,
  verified_earnings numeric(14,2) not null default 0,
  pending_earnings numeric(14,2) not null default 0,
  withdrawable_balance numeric(14,2) not null default 0,
  pending_withdrawals numeric(14,2) not null default 0,
  updated_at timestamptz not null default now()
);

alter table public.wallets
  add column if not exists promotional_balance numeric(14,2) not null default 0,
  add column if not exists verified_earnings numeric(14,2) not null default 0,
  add column if not exists pending_earnings numeric(14,2) not null default 0,
  add column if not exists withdrawable_balance numeric(14,2) not null default 0,
  add column if not exists pending_withdrawals numeric(14,2) not null default 0,
  add column if not exists updated_at timestamptz not null default now();

create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null
);

create table if not exists public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  account_name text not null,
  bank_name text not null,
  account_number text not null,
  payment_purpose text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.bank_accounts
  add column if not exists active boolean not null default true,
  add column if not exists created_at timestamptz not null default now();

alter table public.membership_plans
  add column if not exists name text,
  add column if not exists price numeric(14,2),
  add column if not exists daily_withdrawal_limit numeric(14,2) not null default 0,
  add column if not exists benefits jsonb not null default '[]'::jsonb,
  add column if not exists active boolean not null default true;

do $$
declare
  legacy_name_column text;
  legacy_price_column text;
begin
  foreach legacy_name_column in array array['plan_name', 'title', 'tier_name'] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = 'membership_plans'
        and column_name = legacy_name_column
    ) then
      execute format(
        'update public.membership_plans set name = nullif(btrim(%I::text), '''') where name is null or btrim(name) = ''''',
        legacy_name_column
      );
    end if;
  end loop;

  foreach legacy_price_column in array array['amount', 'cost', 'plan_price'] loop
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public'
        and table_name = 'membership_plans'
        and column_name = legacy_price_column
    ) then
      execute format(
        'update public.membership_plans set price = nullif(regexp_replace(%I::text, ''[^0-9.]'', '''', ''g''), '''')::numeric where price is null',
        legacy_price_column
      );
    end if;
  end loop;
end;
$$;

update public.membership_plans
set name = 'Legacy plan ' || id::text
where name is null or btrim(name) = '';

update public.membership_plans
set price = 0
where price is null;

alter table public.membership_plans
  alter column name set not null,
  alter column price set not null;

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

alter table public.app_settings enable row level security;
alter table public.bank_accounts enable row level security;

grant select, insert, update, delete on public.app_settings to authenticated;
grant select, insert, update, delete on public.bank_accounts to authenticated;
grant select on public.bank_accounts to anon;

drop policy if exists "Owners manage app settings" on public.app_settings;
create policy "Owners manage app settings"
  on public.app_settings
  for all
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "Owners manage bank accounts" on public.bank_accounts;
drop policy if exists "Admins manage bank accounts" on public.bank_accounts;
create policy "Owners manage bank accounts"
  on public.bank_accounts
  for all
  to authenticated
  using (public.is_owner())
  with check (public.is_owner());

drop policy if exists "Active bank accounts are public" on public.bank_accounts;
create policy "Active bank accounts are public"
  on public.bank_accounts
  for select
  to anon, authenticated
  using (active = true);

notify pgrst, 'reload schema';

alter table public.app_settings
  add column if not exists setting_key text,
  add column if not exists setting_value jsonb;

update public.app_settings
set setting_key = coalesce(setting_key, key),
    setting_value = coalesce(setting_value, value)
where setting_key is null
   or setting_value is null;

alter table public.referrals
  add column if not exists referred_user_id uuid references public.profiles(id) on delete set null,
  add column if not exists referral_code text,
  add column if not exists registered_at timestamptz,
  add column if not exists qualified_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'referrals'
      and column_name = 'referred_id'
  ) then
    execute '
      update public.referrals
      set referred_user_id = referred_id
      where referred_user_id is null
    ';
  end if;
end;
$$;

update public.referrals as referral
set referral_code = profile.referral_code
from public.profiles as profile
where referral.referrer_id = profile.id
  and referral.referral_code is null;

update public.referrals
set registered_at = created_at
where registered_at is null;

update public.referrals
set updated_at = now()
where updated_at is null;

alter table public.referrals
  alter column registered_at set default now(),
  alter column registered_at set not null,
  alter column referral_code set not null,
  alter column updated_at set default now(),
  alter column updated_at set not null;

create table if not exists public.referral_rewards (
  id uuid primary key default gen_random_uuid(),
  referral_id uuid not null references public.referrals(id) on delete cascade,
  referrer_id uuid not null references public.profiles(id) on delete cascade,
  referred_user_id uuid not null references public.profiles(id) on delete cascade,
  reward_amount numeric not null check (reward_amount >= 0),
  reward_type text not null check (reward_type in ('referral_bonus', 'registration_bonus', 'qualification_bonus', 'other')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'credited', 'rejected')),
  wallet_transaction_id uuid references public.wallet_transactions(id),
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  credited_at timestamptz,
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists referral_rewards_referrer_id_created_at_idx
  on public.referral_rewards (referrer_id, created_at desc);

alter table public.referral_rewards enable row level security;

grant select, insert, update, delete on public.referral_rewards to authenticated;

drop policy if exists "Users view their own referral rewards" on public.referral_rewards;
create policy "Users view their own referral rewards"
  on public.referral_rewards
  for select
  to authenticated
  using (auth.uid() = referrer_id);

drop policy if exists "Administrators manage referral rewards" on public.referral_rewards;
create policy "Administrators manage referral rewards"
  on public.referral_rewards
  for all
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'))
  with check (public.get_current_admin_role() in ('admin', 'owner'));

create or replace function public.create_referral_reward_on_qualification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  reward_setting text;
  reward_amount numeric;
begin
  if new.status <> 'qualified'
    or (tg_op = 'UPDATE' and old.status = 'qualified') then
    return new;
  end if;

  if exists (
    select 1
    from public.referral_rewards as reward
    where reward.referral_id = new.id
      and reward.reward_type = 'referral_bonus'
  ) then
    return new;
  end if;

  select setting_value ->> 'referralReward'
  into reward_setting
  from public.app_settings
  where setting_key = 'general'
  limit 1;

  if reward_setting is null or btrim(reward_setting) !~ '^[0-9]+([.][0-9]+)?$' then
    raise exception 'A valid referral reward amount is not configured';
  end if;

  reward_amount := reward_setting::numeric;

  insert into public.referral_rewards (
    referral_id,
    referrer_id,
    referred_user_id,
    reward_amount,
    reward_type,
    status,
    admin_note,
    created_at,
    updated_at
  )
  values (
    new.id,
    new.referrer_id,
    new.referred_user_id,
    reward_amount,
    'referral_bonus',
    'pending',
    'Created when the referral qualified.',
    now(),
    now()
  );

  return new;
end;
$$;

drop trigger if exists create_referral_reward_on_qualification on public.referrals;
create trigger create_referral_reward_on_qualification
  after insert or update of status on public.referrals
  for each row
  execute function public.create_referral_reward_on_qualification();

insert into public.referrals (
  referrer_id,
  referred_user_id,
  referral_code,
  status,
  registered_at,
  created_at,
  updated_at
)
select
  referrer.id,
  referred.id,
  upper(btrim(auth_user.raw_user_meta_data ->> 'referral_code')),
  'registered',
  auth_user.created_at,
  auth_user.created_at,
  now()
from auth.users as auth_user
join public.profiles as referred on referred.id = auth_user.id
join public.profiles as referrer
  on upper(btrim(referrer.referral_code)) = upper(btrim(auth_user.raw_user_meta_data ->> 'referral_code'))
 and referrer.id <> auth_user.id
where nullif(btrim(auth_user.raw_user_meta_data ->> 'referral_code'), '') is not null
  and not exists (
    select 1
    from public.referrals as existing
    where existing.referred_user_id = referred.id
  );

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  generated_referral_code text;
  generated_username text;
  supplied_referral_code text;
  referrer_id uuid;
begin
  generated_referral_code :=
    upper(substring(replace(gen_random_uuid()::text, '-', '') from 1 for 10));

  generated_username := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
    'user_' || substring(replace(new.id::text, '-', '') from 1 for 8)
  );

  insert into public.profiles (
    id,
    full_name,
    username,
    phone,
    location,
    referral_code
  )
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    lower(generated_username),
    new.raw_user_meta_data ->> 'phone',
    new.raw_user_meta_data ->> 'location',
    generated_referral_code
  );

  insert into public.wallets (
    user_id,
    promotional_balance,
    earned_balance,
    pending_balance
  )
  values (
    new.id,
    50000,
    0,
    0
  );

  supplied_referral_code := upper(btrim(coalesce(new.raw_user_meta_data ->> 'referral_code', '')));
  if supplied_referral_code <> '' then
    select profile.id
    into referrer_id
    from public.profiles as profile
    where upper(btrim(profile.referral_code)) = supplied_referral_code
      and profile.id <> new.id
    limit 1;

    if referrer_id is not null then
      insert into public.referrals (
        referrer_id,
        referred_user_id,
        referral_code,
        status,
        registered_at,
        created_at,
        updated_at
      )
      values (
        referrer_id,
        new.id,
        supplied_referral_code,
        'registered',
        now(),
        now(),
        now()
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

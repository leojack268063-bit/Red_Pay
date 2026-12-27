alter table public.wallets
  add column if not exists earned_balance numeric(14,2) not null default 0,
  add column if not exists pending_balance numeric(14,2) not null default 0;

update public.wallets
set earned_balance = verified_earnings
where earned_balance = 0
  and verified_earnings > 0;

update public.wallets
set pending_balance = pending_earnings
where pending_balance = 0
  and pending_earnings > 0;

alter table public.wallet_transactions
  add column if not exists type text not null default 'adjustment',
  add column if not exists transaction_type text,
  add column if not exists balance_type text not null default 'earned_balance',
  add column if not exists description text not null default 'Wallet transaction',
  add column if not exists reference text,
  add column if not exists amount numeric(14,2) not null default 0,
  add column if not exists status text not null default 'completed',
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now();

update public.wallet_transactions
set transaction_type = type
where transaction_type is null;

alter table public.wallet_transactions
  alter column transaction_type set default 'adjustment',
  alter column transaction_type set not null;

create table if not exists public.tap_earn_claims (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  amount numeric(14,2) not null check (amount > 0),
  claimed_at timestamptz not null default now(),
  claim_day date not null,
  wallet_transaction_id uuid unique references public.wallet_transactions(id),
  created_at timestamptz not null default now()
);

create index if not exists tap_earn_claims_user_day_idx
  on public.tap_earn_claims (user_id, claim_day);

create index if not exists tap_earn_claims_user_claimed_at_idx
  on public.tap_earn_claims (user_id, claimed_at desc);

alter table public.tap_earn_claims enable row level security;

drop policy if exists "Users read own Tap Earn claims" on public.tap_earn_claims;
create policy "Users read own Tap Earn claims"
  on public.tap_earn_claims
  for select
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.tap_earn_claims from anon, authenticated;
grant select on public.tap_earn_claims to authenticated;

create or replace function public.get_tap_earn_status()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_claim_day date := (now() at time zone 'UTC')::date;
  v_settings jsonb;
  v_enabled boolean;
  v_reward numeric(14,2);
  v_interval_hours integer;
  v_interval_minutes integer;
  v_interval_total integer;
  v_daily_limit integer;
  v_today_count bigint := 0;
  v_total_earnings numeric(14,2) := 0;
  v_last_claimed_at timestamptz;
  v_next_claim_at timestamptz;
  v_next_day timestamptz;
  v_claims jsonb;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  select coalesce(value, setting_value, '{}'::jsonb)
  into v_settings
  from public.app_settings
  where coalesce(key, setting_key) = 'general'
  limit 1;

  v_settings := coalesce(v_settings, '{}'::jsonb);
  v_enabled := coalesce((v_settings ->> 'tapEarnEnabled')::boolean, false);
  v_reward := coalesce(nullif(v_settings ->> 'tapEarnRewardAmount', '')::numeric, 500);
  v_interval_hours := coalesce(nullif(v_settings ->> 'tapEarnIntervalHours', '')::integer, 1);
  v_interval_minutes := coalesce(nullif(v_settings ->> 'tapEarnIntervalMinutes', '')::integer, 0);
  v_interval_total := v_interval_hours * 60 + v_interval_minutes;
  v_daily_limit := coalesce(nullif(v_settings ->> 'tapEarnDailyLimit', '')::integer, 1);

  select
    count(*) filter (where claim_day = v_claim_day),
    coalesce(sum(amount), 0),
    max(claimed_at)
  into v_today_count, v_total_earnings, v_last_claimed_at
  from public.tap_earn_claims
  where user_id = v_user_id;

  if v_last_claimed_at is not null then
    v_next_claim_at := v_last_claimed_at + make_interval(mins => v_interval_total);
  end if;

  if v_today_count >= v_daily_limit then
    v_next_day := (date_trunc('day', v_now at time zone 'UTC') + interval '1 day') at time zone 'UTC';
    if v_next_claim_at is null or v_next_day > v_next_claim_at then
      v_next_claim_at := v_next_day;
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', recent.id,
        'amount', recent.amount,
        'claimedAt', recent.claimed_at
      )
      order by recent.claimed_at desc
    ),
    '[]'::jsonb
  )
  into v_claims
  from (
    select id, amount, claimed_at
    from public.tap_earn_claims
    where user_id = v_user_id
    order by claimed_at desc
    limit 50
  ) as recent;

  return jsonb_build_object(
    'enabled', v_enabled,
    'rewardAmount', v_reward,
    'intervalHours', v_interval_hours,
    'intervalMinutes', v_interval_minutes,
    'dailyLimit', v_daily_limit,
    'todayClaimCount', v_today_count,
    'remainingToday', greatest(v_daily_limit - v_today_count, 0),
    'totalEarnings', v_total_earnings,
    'lastClaimedAt', v_last_claimed_at,
    'nextClaimAt', v_next_claim_at,
    'canClaim', v_enabled
      and v_today_count < v_daily_limit
      and (v_next_claim_at is null or v_next_claim_at <= v_now),
    'serverNow', v_now,
    'claims', v_claims
  );
end;
$$;

create or replace function public.claim_tap_earn_reward()
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_now timestamptz := now();
  v_claim_day date := (now() at time zone 'UTC')::date;
  v_settings jsonb;
  v_enabled boolean;
  v_reward numeric(14,2);
  v_interval_hours integer;
  v_interval_minutes integer;
  v_interval_total integer;
  v_daily_limit integer;
  v_today_count bigint;
  v_last_claimed_at timestamptz;
  v_claim_id uuid;
  v_transaction_id uuid;
  v_total_earnings numeric(14,2);
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 0));

  select coalesce(value, setting_value, '{}'::jsonb)
  into v_settings
  from public.app_settings
  where coalesce(key, setting_key) = 'general'
  limit 1;

  v_settings := coalesce(v_settings, '{}'::jsonb);
  v_enabled := coalesce((v_settings ->> 'tapEarnEnabled')::boolean, false);
  v_reward := coalesce(nullif(v_settings ->> 'tapEarnRewardAmount', '')::numeric, 500);
  v_interval_hours := coalesce(nullif(v_settings ->> 'tapEarnIntervalHours', '')::integer, 1);
  v_interval_minutes := coalesce(nullif(v_settings ->> 'tapEarnIntervalMinutes', '')::integer, 0);
  v_interval_total := v_interval_hours * 60 + v_interval_minutes;
  v_daily_limit := coalesce(nullif(v_settings ->> 'tapEarnDailyLimit', '')::integer, 1);

  if not v_enabled then
    raise exception 'Tap & Earn is disabled';
  end if;

  if v_reward <= 0 or v_interval_total <= 0 or v_daily_limit <= 0 then
    raise exception 'Tap & Earn settings are invalid';
  end if;

  perform 1
  from public.wallets
  where user_id = v_user_id
  for update;

  if not found then
    raise exception 'Wallet not found';
  end if;

  select
    count(*) filter (where claim_day = v_claim_day),
    max(claimed_at)
  into v_today_count, v_last_claimed_at
  from public.tap_earn_claims
  where user_id = v_user_id;

  if v_today_count >= v_daily_limit then
    raise exception 'The daily Tap & Earn limit has been reached';
  end if;

  if v_last_claimed_at is not null
     and v_last_claimed_at + make_interval(mins => v_interval_total) > v_now then
    raise exception 'The next Tap & Earn claim is not available yet';
  end if;

  insert into public.tap_earn_claims (user_id, amount, claimed_at, claim_day)
  values (v_user_id, v_reward, v_now, v_claim_day)
  returning id into v_claim_id;

  update public.wallets
  set earned_balance = coalesce(earned_balance, 0) + v_reward,
      updated_at = v_now
  where user_id = v_user_id;

  insert into public.wallet_transactions (
    user_id,
    type,
    transaction_type,
    amount,
    balance_type,
    description,
    reference,
    status,
    metadata,
    created_at
  )
  values (
    v_user_id,
    'tap_earn_reward',
    'tap_earn_reward',
    v_reward,
    'earned_balance',
    'Tap & Earn reward',
    'TAP-EARN-' || gen_random_uuid()::text,
    'completed',
    jsonb_build_object('claimId', v_claim_id),
    v_now
  )
  returning id into v_transaction_id;

  update public.tap_earn_claims
  set wallet_transaction_id = v_transaction_id
  where id = v_claim_id;

  select coalesce(sum(amount), 0)
  into v_total_earnings
  from public.tap_earn_claims
  where user_id = v_user_id;

  return jsonb_build_object(
    'id', v_claim_id,
    'amount', v_reward,
    'claimedAt', v_now,
    'totalEarnings', v_total_earnings
  );
end;
$$;

revoke all on function public.get_tap_earn_status() from public, anon;
revoke all on function public.claim_tap_earn_reward() from public, anon;
grant execute on function public.get_tap_earn_status() to authenticated;
grant execute on function public.claim_tap_earn_reward() to authenticated;

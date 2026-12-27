create table if not exists public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null,
  target_user_id uuid not null,
  action text not null default 'promotional_balance_updated',
  previous_balance numeric(14,2) not null,
  new_balance numeric(14,2) not null,
  created_at timestamptz not null default now()
);

alter table public.admin_audit_logs
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists admin_id uuid,
  add column if not exists target_user_id uuid,
  add column if not exists action text default 'promotional_balance_updated',
  add column if not exists previous_balance numeric(14,2),
  add column if not exists new_balance numeric(14,2),
  add column if not exists created_at timestamptz default now();

alter table public.admin_audit_logs enable row level security;

drop policy if exists "Admins read promotional balance audit logs" on public.admin_audit_logs;
create policy "Admins read promotional balance audit logs"
  on public.admin_audit_logs
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

create or replace function public.get_admin_wallet_dashboard(p_query text default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth, pg_temp
as $$
declare
  admin_role text := public.get_current_admin_role();
begin
  if admin_role is null or admin_role not in ('admin', 'owner') then
    raise exception 'Administrator access required';
  end if;

  return (
    with matched_accounts as (
      select
        profile.id,
        profile.full_name,
        profile.username,
        account.email,
        coalesce(wallet.promotional_balance, 0) as promotional_balance,
        coalesce(wallet.earned_balance, 0) as earned_balance,
        coalesce(wallet.pending_balance, 0) as pending_balance
      from public.profiles as profile
      left join auth.users as account on account.id = profile.id
      left join public.wallets as wallet on wallet.user_id = profile.id
      where p_query is null
        or profile.full_name ilike '%' || p_query || '%'
        or coalesce(profile.username, '') ilike '%' || p_query || '%'
        or coalesce(account.email, '') ilike '%' || p_query || '%'
      order by profile.full_name
      limit 100
    ),
    recent_transactions as (
      select
        tx.id,
        tx.user_id,
        tx.transaction_type,
        tx.amount,
        tx.description,
        tx.reference,
        tx.status,
        tx.created_at
      from public.wallet_transactions as tx
      order by tx.created_at desc
      limit 100
    )
    select jsonb_build_object(
      'wallet', jsonb_build_object(
        'promotionalBalance', (select coalesce(sum(promotional_balance), 0) from public.wallets),
        'earnedBalance', (select coalesce(sum(earned_balance), 0) from public.wallets),
        'pendingBalance', (select coalesce(sum(pending_balance), 0) from public.wallets),
        'transactions', coalesce((select jsonb_agg(to_jsonb(recent_transactions) order by recent_transactions.created_at desc) from recent_transactions), '[]'::jsonb)
      ),
      'accounts', coalesce((
        select jsonb_agg(
          jsonb_build_object(
            'id', matched_accounts.id,
            'full_name', matched_accounts.full_name,
            'username', matched_accounts.username,
            'email', matched_accounts.email,
            'promotionalBalance', matched_accounts.promotional_balance,
            'earnedBalance', matched_accounts.earned_balance,
            'pendingBalance', matched_accounts.pending_balance
          )
          order by matched_accounts.full_name
        )
        from matched_accounts
      ), '[]'::jsonb)
    )
  );
end;
$$;

create or replace function public.admin_update_promotional_balance(
  p_user_id uuid,
  p_new_balance numeric
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  admin_role text := public.get_current_admin_role();
  previous_balance numeric(14,2);
begin
  if admin_role is null or admin_role not in ('admin', 'owner') then
    raise exception 'Administrator access required';
  end if;
  if p_user_id is null
    or p_new_balance is null
    or p_new_balance < 0
    or p_new_balance > 999999999999.99
    or round(p_new_balance, 2) <> p_new_balance then
    raise exception 'Invalid promotional balance update';
  end if;
  if not exists (select 1 from public.profiles where id = p_user_id) then
    raise exception 'User not found';
  end if;

  select promotional_balance
  into previous_balance
  from public.wallets
  where user_id = p_user_id
  for update;

  if not found then
    previous_balance := 0;
    insert into public.wallets (user_id, promotional_balance, updated_at)
    values (p_user_id, p_new_balance, now());
  else
    update public.wallets
    set promotional_balance = p_new_balance,
        updated_at = now()
    where user_id = p_user_id;
  end if;

  insert into public.admin_audit_logs (
    id,
    admin_id,
    target_user_id,
    action,
    previous_balance,
    new_balance,
    created_at
  )
  values (
    gen_random_uuid(),
    auth.uid(),
    p_user_id,
    'promotional_balance_updated',
    previous_balance,
    p_new_balance,
    now()
  );

  return jsonb_build_object(
    'user_id', p_user_id,
    'promotional_balance', p_new_balance
  );
end;
$$;

revoke all on function public.get_admin_wallet_dashboard(text) from public, anon;
grant execute on function public.get_admin_wallet_dashboard(text) to authenticated;
revoke all on function public.admin_update_promotional_balance(uuid, numeric) from public, anon;
grant execute on function public.admin_update_promotional_balance(uuid, numeric) to authenticated;
grant select on public.admin_audit_logs to authenticated;

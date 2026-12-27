begin;

alter table public.withdrawal_requests
  add column if not exists request_token uuid;

create unique index if not exists withdrawal_requests_user_request_token_key
  on public.withdrawal_requests (user_id, request_token)
  where request_token is not null;

create table if not exists public.withdrawal_history (
  id uuid primary key default gen_random_uuid(),
  withdrawal_id uuid not null references public.withdrawal_requests(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  previous_status text,
  new_status text not null,
  note text not null default '',
  performed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.withdrawal_history enable row level security;

drop policy if exists "Users read own withdrawal history"
  on public.withdrawal_history;
create policy "Users read own withdrawal history"
  on public.withdrawal_history
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Admins read withdrawal history"
  on public.withdrawal_history;
create policy "Admins read withdrawal history"
  on public.withdrawal_history
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

revoke all on public.withdrawal_history from anon;
grant select on public.withdrawal_history to authenticated;

create table if not exists public.withdrawal_fee_proofs (
  id uuid primary key default gen_random_uuid(),
  withdrawal_id uuid not null references public.withdrawal_requests(id) on delete cascade,
  proof_url text not null,
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.withdrawal_fee_proofs enable row level security;

drop policy if exists "Users read own withdrawal fee proofs"
  on public.withdrawal_fee_proofs;
create policy "Users read own withdrawal fee proofs"
  on public.withdrawal_fee_proofs
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.withdrawal_requests as request
      where request.id = withdrawal_fee_proofs.withdrawal_id
        and request.user_id = auth.uid()
    )
  );

drop policy if exists "Users submit own withdrawal fee proofs"
  on public.withdrawal_fee_proofs;
drop policy if exists "Users create own withdrawal fee proofs"
  on public.withdrawal_fee_proofs;
create policy "Users submit own withdrawal fee proofs"
  on public.withdrawal_fee_proofs
  for insert
  to authenticated
  with check (
    status = 'pending'
    and reviewed_by is null
    and reviewed_at is null
    and exists (
      select 1
      from public.withdrawal_requests as request
      where request.id = withdrawal_fee_proofs.withdrawal_id
        and request.user_id = auth.uid()
        and request.status in ('pending', 'under_review', 'approved', 'processing')
    )
  );

drop policy if exists "Admins read withdrawal fee proofs"
  on public.withdrawal_fee_proofs;
drop policy if exists "Admins manage withdrawal fee proofs"
  on public.withdrawal_fee_proofs;
create policy "Admins read withdrawal fee proofs"
  on public.withdrawal_fee_proofs
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

revoke all on public.withdrawal_fee_proofs from anon;
grant select, insert on public.withdrawal_fee_proofs to authenticated;

drop function if exists public.submit_withdrawal_request(
  text,
  numeric,
  text,
  text,
  text
);

create or replace function public.submit_withdrawal_request(
  p_code text,
  p_amount numeric,
  p_bank_name text,
  p_account_name text,
  p_account_number text,
  p_request_token uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  wallet_row public.wallets%rowtype;
  key_row public.access_keys%rowtype;
  withdrawal_row public.withdrawal_requests%rowtype;
  bank_account_id uuid;
  plan_name text;
  fee_percent numeric;
  minimum_amount numeric;
  fee_amount numeric;
  withdrawal_reference text;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_request_token is not null then
    select * into withdrawal_row
    from public.withdrawal_requests
    where user_id = current_user_id
      and request_token = p_request_token
    for update;
    if found then
      if withdrawal_row.amount_ngn is distinct from p_amount
         or not exists (
           select 1
           from public.user_bank_accounts as account
           where account.id = withdrawal_row.bank_account_id
             and account.user_id = current_user_id
             and lower(btrim(account.bank_name)) = lower(btrim(coalesce(p_bank_name, '')))
             and lower(btrim(account.account_name)) = lower(btrim(coalesce(p_account_name, '')))
             and account.account_number = coalesce(p_account_number, '')
         ) then
        raise exception 'This request token was already used with different withdrawal details';
      end if;
      return to_jsonb(withdrawal_row) - 'request_token';
    end if;
  end if;

  if p_amount is null
     or p_amount::text in ('NaN', 'Infinity', '-Infinity')
     or p_amount <= 0
     or p_amount > 999999999999.99 then
    raise exception 'Enter a valid withdrawal amount';
  end if;

  if p_bank_name is null
     or btrim(p_bank_name) = ''
     or p_account_name is null
     or btrim(p_account_name) = ''
     or p_account_number is null
     or p_account_number !~ '^[0-9]{10}$' then
    raise exception 'Complete valid bank details';
  end if;

  select * into wallet_row
  from public.wallets
  where user_id = current_user_id
  for update;
  if not found then
    raise exception 'Wallet not found';
  end if;

  if p_request_token is not null then
    select * into withdrawal_row
    from public.withdrawal_requests
    where user_id = current_user_id
      and request_token = p_request_token
    for update;
    if found then
      if withdrawal_row.amount_ngn is distinct from p_amount
         or not exists (
           select 1
           from public.user_bank_accounts as account
           where account.id = withdrawal_row.bank_account_id
             and account.user_id = current_user_id
             and lower(btrim(account.bank_name)) = lower(btrim(coalesce(p_bank_name, '')))
             and lower(btrim(account.account_name)) = lower(btrim(coalesce(p_account_name, '')))
             and account.account_number = coalesce(p_account_number, '')
         ) then
        raise exception 'This request token was already used with different withdrawal details';
      end if;
      return to_jsonb(withdrawal_row) - 'request_token';
    end if;
  end if;

  if coalesce(wallet_row.earned_balance, 0) < p_amount then
    raise exception 'Insufficient earned balance';
  end if;

  select membership_plan.plan_name into plan_name
  from public.user_memberships as membership
  join public.membership_plans as membership_plan
    on membership_plan.id = membership.plan_id
  where membership.user_id = current_user_id
    and membership.status in ('active', 'approved')
    and (membership.starts_at is null or membership.starts_at <= now())
    and (membership.expires_at is null or membership.expires_at > now())
  order by membership.created_at desc
  limit 1;

  if plan_name is null or lower(plan_name) in ('starter', 'basic') then
    raise exception 'An active eligible membership is required';
  end if;

  select case
           when value->>'withdrawalFeePercent' ~ '^[0-9]+([.][0-9]+)?$'
             then (value->>'withdrawalFeePercent')::numeric
           else null
         end,
         case
           when value->>'minimumWithdrawal' ~ '^[0-9]+([.][0-9]+)?$'
             then (value->>'minimumWithdrawal')::numeric
           else null
         end
  into fee_percent, minimum_amount
  from public.app_settings
  where key = 'general';

  if fee_percent is null
     or fee_percent < 0
     or fee_percent > 100
     or minimum_amount is null
     or minimum_amount <= 0 then
    raise exception 'Withdrawal fee and minimum settings are not configured correctly';
  end if;
  if p_amount < minimum_amount then
    raise exception 'Withdrawal is below the configured minimum';
  end if;

  select * into key_row
  from public.access_keys
  where user_id = current_user_id
    and code = upper(btrim(p_code))
    and status = 'active'
    and uses_remaining > 0
    and (valid_until is null or valid_until > now())
  for update;
  if not found then
    raise exception 'Wrong, expired, or exhausted withdrawal key';
  end if;

  select id into bank_account_id
  from public.user_bank_accounts
  where user_id = current_user_id
    and lower(btrim(bank_name)) = lower(btrim(p_bank_name))
    and lower(btrim(account_name)) = lower(btrim(p_account_name))
    and account_number = p_account_number
  limit 1;

  if bank_account_id is null then
    insert into public.user_bank_accounts (
      user_id,
      account_name,
      account_number,
      bank_name
    )
    values (
      current_user_id,
      btrim(p_account_name),
      p_account_number,
      btrim(p_bank_name)
    )
    returning id into bank_account_id;
  end if;

  fee_amount := round(p_amount * fee_percent / 100, 2);
  withdrawal_reference :=
    'WDR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 16));

  insert into public.withdrawal_requests (
    user_id,
    bank_account_id,
    amount_ngn,
    fee_ngn,
    net_amount_ngn,
    status,
    user_note,
    admin_note,
    payout_reference,
    request_token
  )
  values (
    current_user_id,
    bank_account_id,
    p_amount,
    fee_amount,
    p_amount,
    'pending',
    '',
    '',
    withdrawal_reference,
    p_request_token
  )
  returning * into withdrawal_row;

  update public.wallets
  set earned_balance = earned_balance - p_amount,
      pending_balance = coalesce(pending_balance, 0) + p_amount
  where user_id = current_user_id;

  update public.access_keys
  set uses_remaining = uses_remaining - 1
  where id = key_row.id;

  insert into public.wallet_transactions (
    user_id,
    transaction_type,
    amount,
    description,
    reference,
    status
  )
  values (
    current_user_id,
    'withdrawal',
    p_amount,
    'Withdrawal amount reserved for review',
    withdrawal_reference,
    'pending'
  );

  insert into public.withdrawal_history (
    withdrawal_id,
    user_id,
    previous_status,
    new_status,
    note,
    performed_by
  )
  values (
    withdrawal_row.id,
    current_user_id,
    null,
    'pending',
    'Withdrawal request submitted; earned funds reserved',
    current_user_id
  );

  return to_jsonb(withdrawal_row) - 'request_token';
end;
$$;

create or replace function public.review_withdrawal_request(
  p_withdrawal_id uuid,
  p_status text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  withdrawal_row public.withdrawal_requests%rowtype;
  wallet_row public.wallets%rowtype;
  normalized_status text;
  previous_status text;
  affected_rows integer;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  if public.get_current_admin_role() not in ('owner', 'admin') then
    raise exception 'Administrator access required';
  end if;

  normalized_status := replace(lower(btrim(coalesce(p_status, ''))), '-', '_');
  if normalized_status not in ('under_review', 'approved', 'processing', 'paid', 'rejected') then
    raise exception 'Invalid withdrawal status';
  end if;

  select * into withdrawal_row
  from public.withdrawal_requests
  where id = p_withdrawal_id
  for update;
  if not found then
    raise exception 'Withdrawal not found';
  end if;

  if withdrawal_row.status = normalized_status then
    return to_jsonb(withdrawal_row);
  end if;
  if withdrawal_row.status in ('paid', 'rejected', 'cancelled', 'failed') then
    raise exception 'Withdrawal has already been finalized';
  end if;

  if normalized_status = 'under_review'
     and withdrawal_row.status <> 'pending' then
    raise exception 'Only pending withdrawals can be moved under review';
  end if;
  if normalized_status = 'approved'
     and withdrawal_row.status not in ('pending', 'under_review') then
    raise exception 'Only pending withdrawals can be approved';
  end if;
  if normalized_status = 'processing'
     and withdrawal_row.status <> 'approved' then
    raise exception 'Only approved withdrawals can be processed';
  end if;
  if normalized_status = 'paid'
     and withdrawal_row.status not in ('approved', 'processing') then
    raise exception 'Only approved or processing withdrawals can be marked paid';
  end if;
  if normalized_status = 'rejected'
     and withdrawal_row.status not in ('pending', 'under_review', 'approved', 'processing') then
    raise exception 'This withdrawal cannot be rejected in its current state';
  end if;

  previous_status := withdrawal_row.status;

  select * into wallet_row
  from public.wallets
  where user_id = withdrawal_row.user_id
  for update;
  if not found or coalesce(wallet_row.pending_balance, 0) < withdrawal_row.amount_ngn then
    raise exception 'Reserved withdrawal balance is unavailable; manual review is required';
  end if;

  if normalized_status = 'paid' then
    if not exists (
      select 1
      from public.withdrawal_fee_proofs as proof
      where proof.withdrawal_id = withdrawal_row.id
        and proof.status in ('pending', 'approved')
    ) then
      raise exception 'A valid separate fee payment proof is required before payout';
    end if;

    update public.wallets
    set pending_balance = coalesce(pending_balance, 0) - withdrawal_row.amount_ngn
    where user_id = withdrawal_row.user_id;

    update public.wallet_transactions
    set status = 'successful',
        description = 'Withdrawal paid'
    where reference = withdrawal_row.payout_reference
      and transaction_type = 'withdrawal'
      and status = 'pending';

    get diagnostics affected_rows = row_count;
    if affected_rows <> 1 then
      raise exception 'Withdrawal reservation transaction was not found';
    end if;

    update public.withdrawal_fee_proofs
    set status = 'approved',
        reviewed_by = current_user_id,
        reviewed_at = now()
    where withdrawal_id = withdrawal_row.id
      and status = 'pending';
  elsif normalized_status = 'rejected' then
    update public.wallet_transactions
    set status = 'reversed',
        description = 'Withdrawal reservation refunded after rejection'
    where reference = withdrawal_row.payout_reference
      and transaction_type = 'withdrawal'
      and status = 'pending';

    get diagnostics affected_rows = row_count;
    if affected_rows <> 1 then
      raise exception 'Withdrawal reservation transaction was not found';
    end if;

    update public.wallets
    set earned_balance = coalesce(earned_balance, 0) + withdrawal_row.amount_ngn,
        pending_balance = coalesce(pending_balance, 0) - withdrawal_row.amount_ngn
    where user_id = withdrawal_row.user_id;

    insert into public.wallet_transactions (
      user_id,
      transaction_type,
      amount,
      description,
      reference,
      status
    )
    values (
      withdrawal_row.user_id,
      'refund',
      withdrawal_row.amount_ngn,
      'Rejected withdrawal returned to earned balance',
      'REF-' || withdrawal_row.payout_reference,
      'successful'
    );

  end if;

  update public.withdrawal_requests
  set status = normalized_status,
      admin_note = coalesce(nullif(btrim(p_reason), ''), admin_note),
      reviewed_by = current_user_id,
      reviewed_at = now(),
      paid_at = case when normalized_status = 'paid' then now() else null end
  where id = withdrawal_row.id
  returning * into withdrawal_row;

  insert into public.withdrawal_history (
    withdrawal_id,
    user_id,
    previous_status,
    new_status,
    note,
    performed_by
  )
  values (
    withdrawal_row.id,
    withdrawal_row.user_id,
    previous_status,
    normalized_status,
    coalesce(nullif(btrim(p_reason), ''), 'Status updated to ' || normalized_status),
    current_user_id
  );

  return to_jsonb(withdrawal_row);
end;
$$;

revoke all on function public.submit_withdrawal_request(text, numeric, text, text, text, uuid)
  from public, anon;
grant execute on function public.submit_withdrawal_request(text, numeric, text, text, text, uuid)
  to authenticated;

revoke all on function public.review_withdrawal_request(uuid, text, text)
  from public, anon;
grant execute on function public.review_withdrawal_request(uuid, text, text)
  to authenticated;

notify pgrst, 'reload schema';

commit;

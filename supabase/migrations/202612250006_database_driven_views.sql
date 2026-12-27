alter table public.user_task_completions
  add column if not exists completion_day date;

update public.user_task_completions
set completion_day = (created_at at time zone 'UTC')::date
where completion_day is null;

alter table public.user_task_completions
  alter column completion_day set default (timezone('UTC', now()))::date,
  alter column completion_day set not null;

alter table public.user_task_completions
  drop constraint if exists user_task_completions_user_id_task_id_created_at_date_key;

create unique index if not exists user_task_completions_once_per_day
  on public.user_task_completions (user_id, task_id, completion_day);

insert into public.app_settings (key, value)
values (
  'general',
  jsonb_build_object(
    'platformName', 'RedPay',
    'supportEmail', 'support@redpay.app',
    'referralReward', 5200,
    'withdrawalFeePercent', 10,
    'minimumWithdrawal', 1000,
    'processingTime', '1-2 business days'
  )
)
on conflict (key) do nothing;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  referrer_id uuid;
begin
  insert into public.profiles (id, full_name, username, phone, referral_code)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'New User'),
    coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8)),
    new.raw_user_meta_data->>'phone',
    'RP' || upper(substr(md5(random()::text), 1, 8))
  );
  insert into public.wallets (user_id) values (new.id);

  select id into referrer_id
  from public.profiles
  where upper(referral_code) = upper(trim(coalesce(new.raw_user_meta_data->>'referral_code', '')))
    and id <> new.id
  limit 1;
  if referrer_id is not null then
    insert into public.referrals (referrer_id, referred_id, status, reward_status)
    values (referrer_id, new.id, 'registered', 'pending');
  end if;
  return new;
end;
$$;

alter table public.payment_submissions
  add column if not exists category text,
  add column if not exists metadata jsonb not null default '{}'::jsonb;

update public.payment_submissions
set category = 'legacy'
where category is null or btrim(category) = '';

alter table public.payment_submissions
  alter column category set default 'legacy',
  alter column category set not null;

alter table public.notifications
  add column if not exists body text;

alter table public.withdrawal_requests
  add column if not exists reference text;

update public.withdrawal_requests
set reference = 'LEGACY-' || id::text
where reference is null or btrim(reference) = '';

alter table public.withdrawal_requests
  alter column reference set not null;

create unique index if not exists withdrawal_requests_reference_key
  on public.withdrawal_requests (reference);

alter table public.access_keys
  add column if not exists product_id uuid references public.access_products(id);

alter table public.user_memberships
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz;

alter table public.wallet_transactions
  add column if not exists type text not null default 'adjustment',
  add column if not exists balance_type text not null default 'withdrawable_balance',
  add column if not exists description text not null default 'Wallet adjustment',
  add column if not exists reference text,
  add column if not exists amount numeric(14,2) not null default 0,
  add column if not exists status text not null default 'completed',
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists created_at timestamptz not null default now();

update public.wallet_transactions
set reference = 'LEGACY-' || id::text
where reference is null;

alter table public.wallet_transactions
  alter column reference set not null;

create unique index if not exists wallet_transactions_reference_key
  on public.wallet_transactions (reference);

drop policy if exists "Admins manage task completions" on public.user_task_completions;
create policy "Admins manage task completions"
  on public.user_task_completions for all
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins create notifications" on public.notifications;
create policy "Admins create notifications"
  on public.notifications for insert
  with check (public.is_admin());

drop policy if exists "Admins create audit logs" on public.audit_logs;
create policy "Admins create audit logs"
  on public.audit_logs for insert
  with check (public.is_admin() and admin_id = auth.uid());

drop policy if exists "Users upload own payment proofs" on storage.objects;
create policy "Users upload own payment proofs"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "Users delete own payment proofs" on storage.objects;
create policy "Users delete own payment proofs"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'payment-proofs'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
drop policy if exists "Admins read payment proofs" on storage.objects;
create policy "Admins read payment proofs"
  on storage.objects for select to authenticated
  using (bucket_id = 'payment-proofs' and public.is_admin());

drop policy if exists "Users create own withdrawal fee proofs" on public.withdrawal_fee_proofs;
create policy "Users create own withdrawal fee proofs"
  on public.withdrawal_fee_proofs for insert to authenticated
  with check (
    exists (
      select 1 from public.withdrawal_requests w
      where w.id = withdrawal_id and w.user_id = auth.uid()
    )
  );
drop policy if exists "Admins manage withdrawal fee proofs" on public.withdrawal_fee_proofs;
create policy "Admins manage withdrawal fee proofs"
  on public.withdrawal_fee_proofs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

create or replace function public.get_public_settings()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(jsonb_strip_nulls(jsonb_build_object(
    'platformName', value->'platformName',
    'supportEmail', value->'supportEmail',
    'referralReward', value->'referralReward',
    'withdrawalFeePercent', value->'withdrawalFeePercent',
    'minimumWithdrawal', value->'minimumWithdrawal',
    'processingTime', value->'processingTime'
  )), '{}'::jsonb)
  from public.app_settings
  where key = 'general'
  limit 1;
$$;

create or replace function public.submit_task_for_review(p_task_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  task_reward numeric(14,2);
  result_row public.user_task_completions;
begin
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  select reward into task_reward
  from public.daily_tasks
  where id = p_task_id
    and active = true
    and (start_at is null or start_at <= now())
    and (end_at is null or end_at > now());

  if task_reward is null then
    raise exception 'Task is not available';
  end if;

  insert into public.user_task_completions
    (user_id, task_id, status, reward, completion_day)
  values
    (current_user_id, p_task_id, 'pending', task_reward, (timezone('UTC', now()))::date)
  on conflict (user_id, task_id, completion_day) do nothing
  returning * into result_row;

  if result_row.id is null then
    raise exception 'Task has already been submitted today';
  end if;

  return to_jsonb(result_row);
end;
$$;

create or replace function public.review_task_completion(p_completion_id uuid, p_decision text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  completion_row public.user_task_completions;
  task_title text;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  select c, t.title
    into completion_row, task_title
  from public.user_task_completions c
  join public.daily_tasks t on t.id = c.task_id
  where c.id = p_completion_id
  for update of c;

  if completion_row.id is null or completion_row.status <> 'pending' then
    raise exception 'Pending task submission not found';
  end if;

  update public.user_task_completions
  set status = p_decision,
      claimed_at = case when p_decision = 'approved' then now() else null end
  where id = p_completion_id
  returning * into completion_row;

  if p_decision = 'approved' then
    insert into public.wallets (user_id)
    values (completion_row.user_id)
    on conflict (user_id) do nothing;

    update public.wallets
    set verified_earnings = coalesce(verified_earnings, 0) + completion_row.reward,
        withdrawable_balance = coalesce(withdrawable_balance, 0) + completion_row.reward,
        updated_at = now()
    where user_id = completion_row.user_id;
    insert into public.wallet_transactions
      (user_id, type, amount, balance_type, description, reference, status, metadata)
    values
      (completion_row.user_id, 'task_reward', completion_row.reward,
       'withdrawable_balance', 'Approved task: ' || task_title,
       'TASK-' || completion_row.id::text, 'completed',
       jsonb_build_object('task_id', completion_row.task_id, 'completion_id', completion_row.id));
  end if;

  insert into public.notifications (user_id, title, body, type)
  values (
    completion_row.user_id,
    case when p_decision = 'approved' then 'Task reward approved' else 'Task submission reviewed' end,
    case when p_decision = 'approved'
      then 'Your submission for "' || task_title || '" was approved.'
      else 'Your submission for "' || task_title || '" was not approved.'
    end,
    'task'
  );

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), p_decision || '_task_completion', 'user_task_completion',
          p_completion_id::text, jsonb_build_object('user_id', completion_row.user_id));

  return to_jsonb(completion_row);
end;
$$;

create or replace function public.get_admin_overview()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  return jsonb_build_object(
    'registeredUsers', (select count(*) from public.profiles),
    'verifiedEarnings', (select coalesce(sum(verified_earnings), 0) from public.wallets),
    'pendingPayments', (select count(*) from public.payment_submissions where status = 'pending'),
    'verifiedPayments', (select coalesce(sum(amount), 0) from public.payment_submissions where status = 'approved'),
    'withdrawalRequests', (select count(*) from public.withdrawal_requests where status = 'pending'),
    'activeMemberships', (select count(*) from public.user_memberships where status = 'approved'),
    'recentActivity', coalesce((
      select jsonb_agg(activity order by created_at desc)
      from (
        select jsonb_build_object(
          'id', id, 'title', description, 'type', type, 'amount', amount,
          'status', status, 'created_at', created_at
        ) as activity, created_at
        from public.wallet_transactions
        order by created_at desc
        limit 8
      ) recent
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.get_admin_wallet_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;

  return jsonb_build_object(
    'promotionalBalance', (select coalesce(sum(promotional_balance), 0) from public.wallets),
    'verifiedEarnings', (select coalesce(sum(verified_earnings), 0) from public.wallets),
    'pendingEarnings', (select coalesce(sum(pending_earnings), 0) from public.wallets),
    'transactions', coalesce((
      select jsonb_agg(to_jsonb(recent) order by recent.created_at desc)
      from (
        select id, user_id, type, amount, balance_type, description, reference, status, created_at
        from public.wallet_transactions
        order by created_at desc
        limit 100
      ) recent
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.review_payment_submission(
  p_submission_id uuid,
  p_decision text,
  p_key_code text default null
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  submission_row public.payment_submissions;
  item_id uuid;
  item_name text;
  item_validity text;
  plan_name text;
  valid_days integer;
begin
  if not public.is_admin() then
    raise exception 'Administrator access required';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected';
  end if;

  select * into submission_row
  from public.payment_submissions
  where id = p_submission_id
  for update;

  if submission_row.id is null or submission_row.status <> 'pending' then
    raise exception 'Pending payment submission not found';
  end if;
  if p_decision = 'approved'
     and submission_row.category not in ('access-key', 'membership-upgrade') then
    raise exception 'Payment category must be reviewed manually before approval';
  end if;

  item_id := nullif(submission_row.metadata->>'catalogItemId', '')::uuid;
  item_name := coalesce(submission_row.metadata->>'catalogItemName', '');
  item_validity := submission_row.metadata->>'catalogItemValidity';

  if p_decision = 'approved' and submission_row.category = 'access-key' then
    if item_id is null or p_key_code is null or length(p_key_code) <> 16 then
      raise exception 'A valid key product and generated key are required';
    end if;
    select validity into item_validity from public.access_products
    where id = item_id and active = true;
    if not found then
      raise exception 'Selected key product is no longer available';
    end if;
    if item_validity ~* '^[0-9]+ days?$' then
      valid_days := (regexp_match(item_validity, '[0-9]+'))[1]::integer;
    end if;
    insert into public.access_keys
      (user_id, payment_submission_id, product_id, code, status, valid_until)
    values
      (submission_row.user_id, submission_row.id, item_id, upper(p_key_code), 'active',
       case when valid_days is null then null else now() + make_interval(days => valid_days) end);
  elsif p_decision = 'approved' and submission_row.category = 'membership-upgrade' then
    if item_id is null then
      raise exception 'A valid membership plan is required';
    end if;
    select name into plan_name from public.membership_plans
    where id = item_id and active = true;
    if not found then
      raise exception 'Selected membership plan is no longer available';
    end if;
    insert into public.user_memberships
      (user_id, plan_id, status, approved_by, approved_at, starts_at)
    values
      (submission_row.user_id, item_id, 'approved', auth.uid(), now(), now());
    update public.profiles
    set membership_level = plan_name, updated_at = now()
    where id = submission_row.user_id;
  end if;

  update public.payment_submissions
  set status = p_decision, decided_by = auth.uid(), decision_at = now()
  where id = p_submission_id
  returning * into submission_row;

  insert into public.notifications (user_id, title, body, type)
  values (
    submission_row.user_id,
    case when p_decision = 'approved' then 'Payment proof approved' else 'Payment proof rejected' end,
    case
      when p_decision = 'rejected' then 'Your payment proof was not approved.'
      when submission_row.category = 'access-key' then 'Your key payment was approved. Your key is now available in the Keys page.'
      when submission_row.category = 'membership-upgrade' then 'Your membership payment was approved.'
      else 'Your payment proof was approved.'
    end,
    'payment'
  );
  insert into public.audit_logs (admin_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'payment_' || p_decision, 'payment_submission', p_submission_id::text,
          jsonb_build_object('user_id', submission_row.user_id, 'category', submission_row.category));

  return jsonb_build_object('status', submission_row.status, 'submissionId', submission_row.id);
end;
$$;

create or replace function public.validate_withdrawal_key(p_user_id uuid, p_code text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (auth.uid() = p_user_id or public.is_admin())
    and exists (
      select 1 from public.access_keys
      where user_id = p_user_id
        and code = upper(trim(p_code))
        and status = 'active'
        and (valid_until is null or valid_until > now())
    );
$$;

create or replace function public.submit_withdrawal_request(
  p_code text,
  p_amount numeric,
  p_bank_name text,
  p_account_name text,
  p_account_number text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  current_user_id uuid := auth.uid();
  plan_name text;
  daily_limit numeric(14,2);
  fee_percent numeric(6,2);
  minimum_amount numeric(14,2);
  fee_amount numeric(14,2);
  daily_total numeric(14,2);
  wallet_row public.wallets;
  withdrawal_row public.withdrawal_requests;
  withdrawal_reference text := 'WDR-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
begin
  if current_user_id is null then raise exception 'Authentication required'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'Enter a valid withdrawal amount'; end if;
  if p_bank_name is null or trim(p_bank_name) = '' or p_account_name is null or trim(p_account_name) = ''
     or p_account_number !~ '^[0-9]{10}$' then
    raise exception 'Complete valid bank details';
  end if;
  if not public.validate_withdrawal_key(current_user_id, p_code) then
    raise exception 'Wrong or expired withdrawal key';
  end if;

  select mp.name, mp.daily_withdrawal_limit
  into plan_name, daily_limit
  from public.user_memberships um
  join public.membership_plans mp on mp.id = um.plan_id
  where um.user_id = current_user_id
    and um.status = 'approved'
    and (um.expires_at is null or um.expires_at > now())
  order by um.created_at desc
  limit 1;
  if plan_name is null or lower(plan_name) in ('starter', 'basic') then
    raise exception 'An eligible approved membership is required';
  end if;

  select coalesce((value->>'withdrawalFeePercent')::numeric, 10),
         coalesce((value->>'minimumWithdrawal')::numeric, 1000)
  into fee_percent, minimum_amount
  from public.app_settings
  where key = 'general';
  fee_percent := coalesce(fee_percent, 10);
  minimum_amount := coalesce(minimum_amount, 1000);
  if p_amount < minimum_amount then raise exception 'Withdrawal is below the configured minimum'; end if;
  if daily_limit is not null and p_amount > daily_limit then raise exception 'Withdrawal exceeds your plan limit'; end if;
  select coalesce(sum(requested_amount), 0) into daily_total
  from public.withdrawal_requests
  where user_id = current_user_id
    and created_at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'
    and status not in ('rejected');
  if daily_limit is not null and daily_total + p_amount > daily_limit then
    raise exception 'Withdrawal exceeds your remaining daily plan limit';
  end if;
  fee_amount := round(p_amount * fee_percent / 100, 2);

  select * into wallet_row from public.wallets where user_id = current_user_id for update;
  if wallet_row.user_id is null or coalesce(wallet_row.withdrawable_balance, 0) < p_amount then
    raise exception 'Insufficient withdrawable balance';
  end if;

  insert into public.withdrawal_requests
    (user_id, reference, requested_amount, fee, net_payout, bank_name, account_name, account_number, status)
  values
    (current_user_id, withdrawal_reference, p_amount, fee_amount, p_amount - fee_amount,
     trim(p_bank_name), trim(p_account_name), p_account_number, 'pending')
  returning * into withdrawal_row;

  update public.wallets
  set withdrawable_balance = withdrawable_balance - p_amount,
      pending_withdrawals = coalesce(pending_withdrawals, 0) + p_amount,
      updated_at = now()
  where user_id = current_user_id;

  insert into public.wallet_transactions
    (user_id, type, amount, balance_type, description, reference, status, metadata)
  values
    (current_user_id, 'withdrawal_requested', p_amount, 'withdrawable_balance',
     'Withdrawal request submitted', withdrawal_reference, 'pending',
     jsonb_build_object('withdrawal_id', withdrawal_row.id, 'fee', fee_amount));

  insert into public.notifications (user_id, title, body, type)
  values (current_user_id, 'Withdrawal under review', 'Your withdrawal request has been received.', 'withdrawal');
  return to_jsonb(withdrawal_row);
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
  withdrawal_row public.withdrawal_requests;
begin
  if not public.is_admin() then raise exception 'Administrator access required'; end if;
  if p_status not in ('under-review', 'approved', 'processing', 'paid', 'rejected') then
    raise exception 'Invalid withdrawal status';
  end if;
  select * into withdrawal_row from public.withdrawal_requests
  where id = p_withdrawal_id for update;
  if withdrawal_row.id is null then raise exception 'Withdrawal not found'; end if;
  if withdrawal_row.status in ('paid', 'rejected') then raise exception 'Withdrawal has already been finalized'; end if;
  if p_status = 'paid' and not exists (
    select 1 from public.withdrawal_fee_proofs where withdrawal_id = p_withdrawal_id
  ) then
    raise exception 'Withdrawal fee proof must be submitted before marking paid';
  end if;

  update public.withdrawal_requests
  set status = p_status, rejection_reason = p_reason, decided_by = auth.uid(), updated_at = now()
  where id = p_withdrawal_id
  returning * into withdrawal_row;

  if p_status = 'rejected' then
    update public.wallets
    set withdrawable_balance = coalesce(withdrawable_balance, 0) + withdrawal_row.requested_amount,
        pending_withdrawals = greatest(0, coalesce(pending_withdrawals, 0) - withdrawal_row.requested_amount),
        updated_at = now()
    where user_id = withdrawal_row.user_id;
    insert into public.wallet_transactions
      (user_id, type, amount, balance_type, description, reference, status, metadata)
    values
      (withdrawal_row.user_id, 'withdrawal_refund', withdrawal_row.requested_amount,
       'withdrawable_balance', 'Rejected withdrawal returned to wallet',
       'REF-' || withdrawal_row.reference, 'completed',
       jsonb_build_object('withdrawal_id', withdrawal_row.id));
  elsif p_status = 'paid' then
    update public.wallets
    set pending_withdrawals = greatest(0, coalesce(pending_withdrawals, 0) - withdrawal_row.requested_amount),
        updated_at = now()
    where user_id = withdrawal_row.user_id;
    insert into public.wallet_transactions
      (user_id, type, amount, balance_type, description, reference, status, metadata)
    values
      (withdrawal_row.user_id, 'withdrawal_paid', withdrawal_row.net_payout,
       'withdrawable_balance', 'Withdrawal paid',
       'PAID-' || withdrawal_row.reference, 'completed',
       jsonb_build_object('withdrawal_id', withdrawal_row.id));
  end if;

  insert into public.notifications (user_id, title, body, type)
  values (withdrawal_row.user_id, 'Withdrawal ' || p_status,
          'Your withdrawal is now ' || p_status || '.', 'withdrawal');
  insert into public.audit_logs (admin_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'withdrawal_' || p_status, 'withdrawal_request',
          p_withdrawal_id::text, jsonb_build_object('reason', p_reason));
  return to_jsonb(withdrawal_row);
end;
$$;

revoke all on function public.get_public_settings() from public;
grant execute on function public.get_public_settings() to anon, authenticated;
revoke all on function public.submit_task_for_review(uuid) from public;
grant execute on function public.submit_task_for_review(uuid) to authenticated;
revoke all on function public.review_task_completion(uuid, text) from public;
grant execute on function public.review_task_completion(uuid, text) to authenticated;
revoke all on function public.get_admin_overview() from public;
grant execute on function public.get_admin_overview() to authenticated;
revoke all on function public.get_admin_wallet_summary() from public;
grant execute on function public.get_admin_wallet_summary() to authenticated;
revoke all on function public.review_payment_submission(uuid, text, text) from public;
grant execute on function public.review_payment_submission(uuid, text, text) to authenticated;
revoke all on function public.submit_withdrawal_request(text, numeric, text, text, text) from public;
grant execute on function public.submit_withdrawal_request(text, numeric, text, text, text) to authenticated;
revoke all on function public.review_withdrawal_request(uuid, text, text) from public;
grant execute on function public.review_withdrawal_request(uuid, text, text) to authenticated;
revoke all on function public.validate_withdrawal_key(uuid, text) from public;
grant execute on function public.validate_withdrawal_key(uuid, text) to authenticated;

notify pgrst, 'reload schema';

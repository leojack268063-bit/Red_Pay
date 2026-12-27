alter table public.membership_plans enable row level security;
alter table public.user_memberships enable row level security;
alter table public.payment_submissions enable row level security;
alter table public.profiles enable row level security;

drop policy if exists "Administrators view membership profiles" on public.profiles;
create policy "Administrators view membership profiles"
  on public.profiles
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

drop policy if exists "Administrators manage membership plans" on public.membership_plans;
create policy "Administrators manage membership plans"
  on public.membership_plans
  for all
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'))
  with check (public.get_current_admin_role() in ('admin', 'owner'));

drop policy if exists "Administrators view user memberships" on public.user_memberships;
create policy "Administrators view user memberships"
  on public.user_memberships
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

drop policy if exists "Administrators view membership payments" on public.payment_submissions;
create policy "Administrators view membership payments"
  on public.payment_submissions
  for select
  to authenticated
  using (public.get_current_admin_role() in ('admin', 'owner'));

drop policy if exists "Authenticated users view membership plans" on public.membership_plans;
create policy "Authenticated users view membership plans"
  on public.membership_plans
  for select
  to authenticated
  using (
    is_active = true
    or exists (
      select 1
      from public.user_memberships as membership
      where membership.plan_id = membership_plans.id
        and membership.user_id = auth.uid()
    )
  );

drop policy if exists "Users view their own memberships" on public.user_memberships;
create policy "Users view their own memberships"
  on public.user_memberships
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users view their own membership payments" on public.payment_submissions;
create policy "Users view their own membership payments"
  on public.payment_submissions
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Users create their own membership payments" on public.payment_submissions;
create policy "Users create their own membership payments"
  on public.payment_submissions
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create or replace function public.review_membership_payment(
  p_submission_id uuid,
  p_decision text,
  p_admin_note text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  admin_role text := public.get_current_admin_role();
  submission_row public.payment_submissions;
  plan_row public.membership_plans;
  membership_row public.user_memberships;
  previous_membership record;
  previous_plan_name text;
  decision_status text;
begin
  if admin_role is null or admin_role not in ('admin', 'owner') then
    raise exception 'Administrator access required';
  end if;
  if p_decision is null
    or lower(btrim(p_decision)) not in ('approve', 'reject', 'approved', 'rejected') then
    raise exception 'Decision must be approve or reject';
  end if;
  decision_status := case
    when lower(btrim(p_decision)) in ('approve', 'approved') then 'approved'
    else 'rejected'
  end;

  select *
  into submission_row
  from public.payment_submissions
  where id = p_submission_id
  for update;

  if submission_row.id is null then
    raise exception 'Payment submission not found';
  end if;
  if submission_row.status not in ('under_review', 'pending') then
    raise exception 'Payment has already been reviewed';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(submission_row.user_id::text, 0));

  select *
  into plan_row
  from public.membership_plans
  where id = submission_row.plan_id
  for share;

  if plan_row.id is null then
    raise exception 'Membership plan not found';
  end if;
  if decision_status = 'approved' and not plan_row.is_active then
    raise exception 'Membership plan is no longer active';
  end if;
  if plan_row.duration_days < 1 then
    raise exception 'Membership plan duration must be positive';
  end if;

  if decision_status = 'approved' then
    for previous_membership in
      select membership.id, membership.status, plan.plan_name
      from public.user_memberships as membership
      left join public.membership_plans as plan on plan.id = membership.plan_id
      where membership.user_id = submission_row.user_id
        and membership.status = 'approved'
        and (membership.starts_at is null or membership.starts_at <= now())
        and (membership.expires_at is null or membership.expires_at > now())
      order by membership.starts_at desc nulls last, membership.created_at desc
      for update of membership
    loop
      if previous_plan_name is null then
        previous_plan_name := previous_membership.plan_name;
      end if;

      update public.user_memberships
      set status = 'replaced',
          expires_at = now(),
          updated_at = now()
      where id = previous_membership.id;

      insert into public.membership_history (
        user_id,
        membership_id,
        previous_plan,
        new_plan,
        action,
        previous_status,
        new_status,
        note,
        performed_by
      )
      values (
        submission_row.user_id,
        previous_membership.id,
        previous_membership.plan_name,
        plan_row.plan_name,
        'replaced_by_upgrade',
        previous_membership.status,
        'replaced',
        'Replaced after membership payment approval.',
        auth.uid()
      );
    end loop;

    insert into public.user_memberships (
      user_id,
      plan_id,
      status,
      starts_at,
      expires_at,
      payment_reference,
      activated_by,
      activated_at,
      updated_at
    )
    values (
      submission_row.user_id,
      submission_row.plan_id,
      'approved',
      now(),
      now() + make_interval(days => plan_row.duration_days),
      submission_row.payment_reference,
      auth.uid(),
      now(),
      now()
    )
    returning * into membership_row;

    insert into public.membership_history (
      user_id,
      membership_id,
      previous_plan,
      new_plan,
      action,
      previous_status,
      new_status,
      note,
      performed_by
    )
    values (
      submission_row.user_id,
      membership_row.id,
      previous_plan_name,
      plan_row.plan_name,
      'activated',
      case when previous_plan_name is null then null else 'approved' end,
      'approved',
      coalesce(nullif(btrim(p_admin_note), ''), 'Membership payment approved.'),
      auth.uid()
    );
  else
    insert into public.membership_history (
      user_id,
      membership_id,
      previous_plan,
      new_plan,
      action,
      previous_status,
      new_status,
      note,
      performed_by
    )
    values (
      submission_row.user_id,
      null,
      null,
      plan_row.plan_name,
      'payment_rejected',
      submission_row.status,
      'rejected',
      coalesce(nullif(btrim(p_admin_note), ''), 'Membership payment rejected.'),
      auth.uid()
    );
  end if;

  update public.payment_submissions
  set status = decision_status,
      reviewed_by = auth.uid(),
      reviewed_at = now(),
      admin_note = coalesce(nullif(btrim(p_admin_note), ''), ''),
      membership_id = case when decision_status = 'approved' then membership_row.id else null end,
      updated_at = now()
  where id = p_submission_id
  returning * into submission_row;

  insert into public.audit_logs (admin_id, action, entity_type, entity_id, metadata)
  values (
    auth.uid(),
    'membership_payment_' || decision_status,
    'payment_submission',
    p_submission_id::text,
    jsonb_build_object(
      'user_id', submission_row.user_id,
      'plan_id', submission_row.plan_id,
      'membership_id', submission_row.membership_id,
      'amount_ngn', submission_row.amount_ngn
    )
  );

  return jsonb_build_object(
    'status', submission_row.status,
    'submissionId', submission_row.id,
    'membershipId', submission_row.membership_id,
    'planName', plan_row.plan_name
  );
end;
$$;

revoke all on function public.review_membership_payment(uuid, text, text) from public, anon;
grant execute on function public.review_membership_payment(uuid, text, text) to authenticated;

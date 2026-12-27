do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'reward'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'reward_amount'
  ) then
    alter table public.daily_tasks rename column reward to reward_amount;
  elsif not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'reward_amount'
  ) then
    alter table public.daily_tasks
      add column reward_amount numeric not null default 0;
  end if;

  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'completion_limit'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'daily_limit'
  ) then
    alter table public.daily_tasks rename column completion_limit to daily_limit;
  elsif not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'daily_limit'
  ) then
    alter table public.daily_tasks
      add column daily_limit integer not null default 1;
  end if;
end;
$$;

alter table public.daily_tasks
  add column if not exists icon text not null default 'gift',
  add column if not exists task_type text not null default 'daily',
  add column if not exists updated_at timestamptz not null default now();

update public.daily_tasks
set description = ''
where description is null;

alter table public.daily_tasks
  alter column description set default '',
  alter column description set not null,
  alter column reward_amount set default 0,
  alter column reward_amount set not null,
  alter column daily_limit set default 1,
  alter column daily_limit set not null;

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

  select reward_amount into task_reward
  from public.daily_tasks
  where id = p_task_id
    and is_active = true;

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

notify pgrst, 'reload schema';

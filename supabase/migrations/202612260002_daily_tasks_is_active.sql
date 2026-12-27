do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'active'
  ) and not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'is_active'
  ) then
    alter table public.daily_tasks rename column active to is_active;
  elsif not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'daily_tasks'
      and column_name = 'is_active'
  ) then
    alter table public.daily_tasks
      add column is_active boolean not null default true;
  end if;
end;
$$;

drop policy if exists "Active public tasks" on public.daily_tasks;
create policy "Active public tasks"
  on public.daily_tasks
  for select
  to anon, authenticated
  using (is_active = true);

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
    and is_active = true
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

notify pgrst, 'reload schema';

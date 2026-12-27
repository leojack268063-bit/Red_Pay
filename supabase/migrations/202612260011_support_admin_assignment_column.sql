alter table public.support_conversations
  add column if not exists assigned_admin_id uuid references public.profiles(id);

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'support_conversations'
      and column_name = 'assigned_agent'
  ) then
    execute '
      update public.support_conversations
      set assigned_admin_id = assigned_agent
      where assigned_admin_id is null
        and assigned_agent is not null
    ';
  end if;
end;
$$;

do $$
declare
  existing_policy record;
begin
  for existing_policy in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('support_conversations', 'support_messages')
  loop
    execute format(
      'drop policy %I on %I.%I',
      existing_policy.policyname,
      existing_policy.schemaname,
      existing_policy.tablename
    );
  end loop;
end;
$$;

alter table public.support_conversations enable row level security;
alter table public.support_messages enable row level security;

revoke all privileges on table public.support_conversations, public.support_messages
  from anon, authenticated;
grant select, insert on table public.support_conversations, public.support_messages
  to authenticated;

create policy "Customers read own support conversations"
  on public.support_conversations
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Customers create own support conversations"
  on public.support_conversations
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and status = 'open'
    and ai_enabled = true
    and needs_human = false
    and assigned_agent is null
    and assigned_admin_id is null
  );

create policy "Admins manage support conversations"
  on public.support_conversations
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

create policy "Customers read own support messages"
  on public.support_messages
  for select
  to authenticated
  using (
    exists (
      select 1
      from public.support_conversations as conversation
      where conversation.id = support_messages.conversation_id
        and conversation.user_id = auth.uid()
    )
  );

create policy "Customers send messages in own support conversations"
  on public.support_messages
  for insert
  to authenticated
  with check (
    auth.uid() = sender_id
    and role = 'user'
    and sender_role = 'user'
    and exists (
      select 1
      from public.support_conversations as conversation
      where conversation.id = support_messages.conversation_id
        and conversation.user_id = auth.uid()
    )
  );

create policy "Admins manage support messages"
  on public.support_messages
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

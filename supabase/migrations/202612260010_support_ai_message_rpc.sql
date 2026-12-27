grant select, insert on public.support_conversations to authenticated;
grant select, insert on public.support_messages to authenticated;

drop policy if exists "Users create own support conversations" on public.support_conversations;
create policy "Users create own support conversations"
  on public.support_conversations
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Users add messages to own conversations" on public.support_messages;
create policy "Users add messages to own conversations"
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
      where conversation.id = conversation_id
        and conversation.user_id = auth.uid()
    )
  );

create or replace function public.support_add_ai_message(
  p_conversation_id uuid,
  p_body text,
  p_escalation boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_user_id uuid := auth.uid();
  v_conversation public.support_conversations%rowtype;
  v_message public.support_messages%rowtype;
  v_escalation boolean := coalesce(p_escalation, false);
  v_body text := btrim(coalesce(p_body, ''));
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if v_body = '' or length(v_body) > 2000 then
    raise exception 'A valid support reply is required';
  end if;

  select *
  into v_conversation
  from public.support_conversations
  where id = p_conversation_id
    and user_id = v_user_id
  for update;

  if not found then
    raise exception 'Support conversation not found';
  end if;

  if v_conversation.status = 'closed' then
    raise exception 'Support conversation is closed';
  end if;

  insert into public.support_messages (
    conversation_id,
    role,
    sender_role,
    body
  )
  values (
    p_conversation_id,
    'assistant',
    'ai',
    v_body
  )
  returning * into v_message;

  update public.support_conversations
  set needs_human = needs_human or v_escalation,
      status = case when v_escalation then 'needs-human' else status end,
      updated_at = now()
  where id = p_conversation_id;

  return to_jsonb(v_message);
end;
$$;

revoke all on function public.support_add_ai_message(uuid, text, boolean) from public, anon;
grant execute on function public.support_add_ai_message(uuid, text, boolean) to authenticated;

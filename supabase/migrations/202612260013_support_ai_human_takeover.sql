create or replace function public.support_add_ai_message(
  p_conversation_id uuid,
  p_body text,
  p_escalation boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path = ''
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

  if v_conversation.status = 'closed' or v_conversation.status = 'resolved' then
    raise exception 'Support conversation is closed';
  end if;

  if v_conversation.status = 'human-responding' then
    return jsonb_build_object(
      'conversationId', p_conversation_id,
      'humanMode', true,
      'assistantMessage', null,
      'escalation', false
    );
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

  return to_jsonb(v_message) || jsonb_build_object('humanMode', false);
end;
$$;

revoke all on function public.support_add_ai_message(uuid, text, boolean) from public, anon;
grant execute on function public.support_add_ai_message(uuid, text, boolean) to authenticated;

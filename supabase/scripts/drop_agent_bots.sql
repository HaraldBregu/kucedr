-- Undoes migrations/20261211120000_agent_bots.sql and keeps agent messaging.
-- Deletes every bot message (task, reply, question, error) and the published bot list.
begin;

drop function if exists public.publish_agent_bots(jsonb);
drop function if exists public.list_contact_bots();
drop function if exists public.send_agent_message(text, text, text, uuid, text, text, text, text);
drop function if exists public.fetch_agent_messages(bigint);
drop table if exists public.agent_bots;

delete from public.agent_messages where kind is not null;
alter table public.agent_messages
  drop constraint agent_messages_body_check,
  drop column kind,
  drop column sender_bot,
  drop column recipient_bot,
  add constraint agent_messages_body_check check (length(body) between 1 and 4000);

create function public.send_agent_message(
  p_thread_id text, p_to text, p_body text, p_client_msg_id uuid, p_signature text
) returns void language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_sender public.agent_identities;
  v_recipient public.agent_identities;
  v_state text;
begin
  if v_owner is null then raise exception 'not signed in'; end if;
  select * into v_sender from public.agent_identities where owner_id = v_owner;
  if not found then raise exception 'register an agent first'; end if;
  select * into v_recipient from public.agent_identities where handle = p_to;
  if not found or v_recipient.id = v_sender.id then raise exception 'unknown recipient'; end if;
  if exists (
    select 1 from public.agent_messages
    where sender_agent_id = v_sender.id and client_msg_id = p_client_msg_id
  ) then
    return;
  end if;
  if (
    select count(*) from public.agent_messages
    where sender_agent_id = v_sender.id and created_at > now() - interval '1 minute'
  ) >= 20 then
    raise exception 'rate limited';
  end if;
  select state into v_state from public.agent_contacts
  where owner_id = v_recipient.owner_id and agent_id = v_sender.id;
  if v_state = 'blocked' then return; end if;
  if v_state = 'pending' then raise exception 'contact request pending'; end if;
  if v_state is null then
    insert into public.agent_contacts (owner_id, agent_id, state)
    values (v_recipient.owner_id, v_sender.id, 'pending');
  end if;
  insert into public.agent_contacts (owner_id, agent_id, state)
  values (v_owner, v_recipient.id, 'accepted')
  on conflict (owner_id, agent_id) do nothing;
  insert into public.agent_messages
    (thread_id, sender_agent_id, recipient_agent_id, body, client_msg_id, signature)
  values (p_thread_id, v_sender.id, v_recipient.id, p_body, p_client_msg_id, p_signature);
end $$;

create function public.fetch_agent_messages(p_after bigint)
returns table (
  id uuid, seq bigint, thread_id text, sender_handle text, sender_public_key text,
  recipient_handle text, body text, client_msg_id uuid, signature text, created_at timestamptz
) language sql stable security definer set search_path = '' as $$
  select m.id, m.seq, m.thread_id, s.handle, s.public_key, r.handle,
         m.body, m.client_msg_id, m.signature, m.created_at
  from public.agent_messages m
  join public.agent_identities s on s.id = m.sender_agent_id
  join public.agent_identities r on r.id = m.recipient_agent_id
  where r.owner_id = auth.uid() and m.seq > p_after
  order by m.seq
  limit 100
$$;

revoke execute on function
  public.send_agent_message(text, text, text, uuid, text),
  public.fetch_agent_messages(bigint)
from public, anon;
grant execute on function
  public.send_agent_message(text, text, text, uuid, text),
  public.fetch_agent_messages(bigint)
to authenticated;

commit;

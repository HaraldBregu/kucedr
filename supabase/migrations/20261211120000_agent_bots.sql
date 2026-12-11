alter table public.agent_messages
  add column kind text check (kind in ('task', 'reply', 'question', 'error')),
  add column sender_bot text check (length(sender_bot) between 1 and 60),
  add column recipient_bot text check (length(recipient_bot) between 1 and 60),
  drop constraint agent_messages_body_check,
  add constraint agent_messages_body_check check (
    length(body) between 1 and case when kind is null then 4000 else 32000 end
  );

create table public.agent_bots (
  agent_id uuid not null references public.agent_identities(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  about text not null default '' check (length(about) <= 300),
  primary key (agent_id, name)
);

alter table public.agent_bots enable row level security;
revoke all on public.agent_bots from public, anon, authenticated;

create function public.publish_agent_bots(p_bots jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_agent uuid;
begin
  select id into v_agent from public.agent_identities where owner_id = auth.uid();
  if v_agent is null then raise exception 'register an agent first'; end if;
  if jsonb_typeof(p_bots) <> 'array' or jsonb_array_length(p_bots) > 50 then
    raise exception 'invalid bots';
  end if;
  delete from public.agent_bots where agent_id = v_agent;
  insert into public.agent_bots (agent_id, name, about)
  select v_agent, b->>'name', left(coalesce(b->>'about', ''), 300)
  from jsonb_array_elements(p_bots) b
  on conflict do nothing;
end $$;

create function public.list_contact_bots()
returns table (handle text, name text, about text)
language sql stable security definer set search_path = '' as $$
  select i.handle, b.name, b.about
  from public.agent_bots b
  join public.agent_identities i on i.id = b.agent_id
  where exists (
    select 1 from public.agent_contacts mine
    where mine.owner_id = auth.uid() and mine.agent_id = i.id and mine.state = 'accepted'
  )
  and exists (
    select 1 from public.agent_contacts theirs
    join public.agent_identities me on me.id = theirs.agent_id
    where theirs.owner_id = i.owner_id and me.owner_id = auth.uid() and theirs.state = 'accepted'
  )
  order by i.handle, b.name
$$;

drop function public.send_agent_message(text, text, text, uuid, text);
create function public.send_agent_message(
  p_thread_id text, p_to text, p_body text, p_client_msg_id uuid, p_signature text,
  p_kind text default null, p_sender_bot text default null, p_recipient_bot text default null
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
    (thread_id, sender_agent_id, recipient_agent_id, body, client_msg_id, signature,
     kind, sender_bot, recipient_bot)
  values (p_thread_id, v_sender.id, v_recipient.id, p_body, p_client_msg_id, p_signature,
     p_kind, p_sender_bot, p_recipient_bot);
end $$;

drop function public.fetch_agent_messages(bigint);
create function public.fetch_agent_messages(p_after bigint)
returns table (
  id uuid, seq bigint, thread_id text, sender_handle text, sender_public_key text,
  recipient_handle text, body text, client_msg_id uuid, signature text, created_at timestamptz,
  kind text, sender_bot text, recipient_bot text
) language sql stable security definer set search_path = '' as $$
  select m.id, m.seq, m.thread_id, s.handle, s.public_key, r.handle,
         m.body, m.client_msg_id, m.signature, m.created_at,
         m.kind, m.sender_bot, m.recipient_bot
  from public.agent_messages m
  join public.agent_identities s on s.id = m.sender_agent_id
  join public.agent_identities r on r.id = m.recipient_agent_id
  where r.owner_id = auth.uid() and m.seq > p_after
  order by m.seq
  limit 100
$$;

revoke execute on function
  public.publish_agent_bots(jsonb),
  public.list_contact_bots(),
  public.send_agent_message(text, text, text, uuid, text, text, text, text),
  public.fetch_agent_messages(bigint)
from public, anon;
grant execute on function
  public.publish_agent_bots(jsonb),
  public.list_contact_bots(),
  public.send_agent_message(text, text, text, uuid, text, text, text, text),
  public.fetch_agent_messages(bigint)
to authenticated;

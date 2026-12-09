create table public.agent_identities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  handle text not null unique check (handle ~ '^[a-z0-9][a-z0-9_-]{0,63}$'),
  public_key text not null check (length(public_key) between 60 and 400),
  created_at timestamptz not null default now()
);

create table public.agent_contacts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  agent_id uuid not null references public.agent_identities(id) on delete cascade,
  state text not null check (state in ('pending', 'accepted', 'blocked')),
  created_at timestamptz not null default now(),
  primary key (owner_id, agent_id)
);

create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity unique,
  thread_id text not null check (length(thread_id) between 1 and 128),
  sender_agent_id uuid not null references public.agent_identities(id) on delete cascade,
  recipient_agent_id uuid not null references public.agent_identities(id) on delete cascade,
  body text not null check (length(body) between 1 and 4000),
  client_msg_id uuid not null,
  signature text not null check (length(signature) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (sender_agent_id, client_msg_id)
);
create index agent_messages_recipient_seq_idx on public.agent_messages(recipient_agent_id, seq);
create index agent_messages_sender_created_idx on public.agent_messages(sender_agent_id, created_at);

alter table public.agent_identities enable row level security;
alter table public.agent_contacts enable row level security;
alter table public.agent_messages enable row level security;
revoke all on public.agent_identities, public.agent_contacts, public.agent_messages from public, anon, authenticated;
grant select on public.agent_identities, public.agent_contacts to authenticated;
grant select, delete on public.agent_messages to authenticated;

create policy agent_identities_select on public.agent_identities
  for select to authenticated using (true);

create policy agent_contacts_select on public.agent_contacts
  for select to authenticated using (owner_id = (select auth.uid()));

create policy agent_messages_select on public.agent_messages
  for select to authenticated using (
    exists (
      select 1 from public.agent_identities i
      where i.owner_id = (select auth.uid())
        and i.id in (agent_messages.sender_agent_id, agent_messages.recipient_agent_id)
    )
  );

create policy agent_messages_delete on public.agent_messages
  for delete to authenticated using (
    exists (
      select 1 from public.agent_identities i
      where i.owner_id = (select auth.uid()) and i.id = agent_messages.recipient_agent_id
    )
  );

create function public.register_agent(p_public_key text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_handle text;
begin
  if v_owner is null then raise exception 'not signed in'; end if;
  insert into public.agent_identities (owner_id, handle, public_key)
  values (v_owner, 'a' || substr(replace(v_owner::text, '-', ''), 1, 15), p_public_key)
  on conflict (owner_id) do update set public_key = excluded.public_key
  returning handle into v_handle;
  return v_handle;
end $$;

create function public.decide_agent_contact(p_handle text, p_state text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid := auth.uid();
  v_agent uuid;
begin
  if v_owner is null then raise exception 'not signed in'; end if;
  if p_state not in ('accepted', 'blocked') then raise exception 'invalid state'; end if;
  select id into v_agent from public.agent_identities where handle = p_handle;
  if v_agent is null then raise exception 'unknown agent'; end if;
  insert into public.agent_contacts (owner_id, agent_id, state)
  values (v_owner, v_agent, p_state)
  on conflict (owner_id, agent_id) do update set state = excluded.state;
end $$;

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
  public.register_agent(text),
  public.decide_agent_contact(text, text),
  public.send_agent_message(text, text, text, uuid, text),
  public.fetch_agent_messages(bigint)
from public, anon;
grant execute on function
  public.register_agent(text),
  public.decide_agent_contact(text, text),
  public.send_agent_message(text, text, text, uuid, text),
  public.fetch_agent_messages(bigint)
to authenticated;

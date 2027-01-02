-- Undoes every migration in supabase/migrations and drops public.profiles: all agent_* and storage_*
-- tables with their functions. Deletes every handle, contact, message, published bot, account name and
-- the whole version history index (workspaces, files, versions, uploads, provider connections).
begin;

do $$
declare
  r record;
begin
  for r in
    select p.oid::regprocedure as signature
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and (p.proname like 'storage\_%' or p.proname in (
        'register_agent', 'decide_agent_contact', 'send_agent_message',
        'fetch_agent_messages', 'publish_agent_bots', 'list_contact_bots'))
  loop
    execute 'drop function ' || r.signature || ' cascade';
  end loop;
  -- Dropping a table also takes it out of the supabase_realtime publication.
  for r in
    select tablename from pg_tables
    where schemaname = 'public' and (tablename like 'storage\_%' or tablename like 'agent\_%')
  loop
    execute format('drop table public.%I cascade', r.tablename);
  end loop;
end $$;

drop table if exists public.profiles cascade;

drop trigger if exists create_account on auth.users;
drop function if exists public.account(), public.account_of(uuid), public.create_account(), public.purchased_of(uuid),
  public.record_usage(uuid, text, text, bigint, bigint, bigint, boolean) cascade;
drop table if exists public.purchases, public.usage, public.accounts cascade;

drop policy if exists agent_relay_receive on realtime.messages;
drop policy if exists agent_relay_send on realtime.messages;

commit;

-- What is left; expect no rows.
select tablename from pg_tables where schemaname = 'public';

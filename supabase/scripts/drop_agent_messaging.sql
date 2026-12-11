-- Undoes all three agent migrations (20261209120000, 20261210120000, 20261211120000).
-- Deletes every handle, contact, message and published bot. Storage tables are not touched.
begin;

drop function if exists public.publish_agent_bots(jsonb);
drop function if exists public.list_contact_bots();
drop function if exists public.send_agent_message(text, text, text, uuid, text, text, text, text);
drop function if exists public.send_agent_message(text, text, text, uuid, text);
drop function if exists public.fetch_agent_messages(bigint);
drop function if exists public.decide_agent_contact(text, text);
drop function if exists public.register_agent(text);

-- Dropping a table also takes it out of the supabase_realtime publication.
drop table if exists public.agent_bots;
drop table if exists public.agent_messages;
drop table if exists public.agent_contacts;
drop table if exists public.agent_identities;

commit;

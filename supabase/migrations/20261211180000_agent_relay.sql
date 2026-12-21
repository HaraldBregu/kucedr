-- Bot tasks and replies travel as Realtime broadcasts on the private channel agent:<account id>.
-- A broadcast passes through and is never written to a table; these two rules only say who may use a channel.

-- An account listens on its own channel and on no one else's.
create policy agent_relay_receive on realtime.messages
	for select to authenticated
	using (extension = 'broadcast' and realtime.topic() = 'agent:' || (select auth.uid())::text);

-- Any signed-in account may send to an account's channel.
create policy agent_relay_send on realtime.messages
	for insert to authenticated
	with check (extension = 'broadcast' and realtime.topic() like 'agent:%');

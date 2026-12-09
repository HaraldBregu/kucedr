import type { SupabaseClient } from '@supabase/supabase-js';
import type { MessageTransport, WireMessage } from './types';

interface Row {
	id: string;
	seq: number;
	thread_id: string;
	sender_handle: string;
	sender_public_key: string;
	recipient_handle: string;
	body: string;
	client_msg_id: string;
	signature: string;
	created_at: string;
}

export function supabaseTransport(client: SupabaseClient): MessageTransport {
	return {
		async register(publicKey) {
			const { data, error } = await client.rpc('register_agent', { p_public_key: publicKey });
			if (error || typeof data !== 'string') throw new Error('The agent could not be registered.');
			return data;
		},
		async send(message) {
			const { error } = await client.rpc('send_agent_message', {
				p_thread_id: message.threadId,
				p_to: message.to,
				p_body: message.body,
				p_client_msg_id: message.clientId,
				p_signature: message.signature,
			});
			if (error) throw new Error('The message could not be sent.');
		},
		async decide(handle, decision) {
			const { error } = await client.rpc('decide_agent_contact', { p_handle: handle, p_state: decision });
			if (error) throw new Error('The decision could not be saved.');
		},
		async fetch(after) {
			const { data, error } = await client.rpc('fetch_agent_messages', { p_after: after });
			if (error) throw new Error('Messages could not be fetched.');
			return ((data ?? []) as Row[]).map(
				(row): WireMessage => ({
					id: row.id,
					seq: Number(row.seq),
					threadId: row.thread_id,
					from: row.sender_handle,
					fromKey: row.sender_public_key,
					to: row.recipient_handle,
					body: row.body,
					clientId: row.client_msg_id,
					signature: row.signature,
					at: row.created_at,
				})
			);
		},
	};
}

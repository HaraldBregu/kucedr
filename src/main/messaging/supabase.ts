import type { SupabaseClient } from '@supabase/supabase-js';
import type { MessageKind, RemoteBot } from '../../shared/messaging';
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
	kind: string | null;
	sender_bot: string | null;
	recipient_bot: string | null;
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
				...(message.kind
					? { p_kind: message.kind, p_sender_bot: message.fromBot ?? null, p_recipient_bot: message.bot ?? null }
					: {}),
			});
			if (error) throw new Error('The message could not be sent.');
		},
		async decide(handle, decision) {
			const { error } = await client.rpc('decide_agent_contact', { p_handle: handle, p_state: decision });
			if (error) throw new Error('The decision could not be saved.');
		},
		async publish(bots) {
			const { error } = await client.rpc('publish_agent_bots', { p_bots: bots });
			if (error) throw new Error('The bots could not be published.');
		},
		async bots() {
			const { data, error } = await client.rpc('list_contact_bots');
			if (error) throw new Error("The contacts' bots could not be listed.");
			return (data ?? []) as RemoteBot[];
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
					...(row.kind ? { kind: row.kind as MessageKind } : {}),
					...(row.recipient_bot ? { bot: row.recipient_bot } : {}),
					...(row.sender_bot ? { fromBot: row.sender_bot } : {}),
				})
			);
		},
	};
}

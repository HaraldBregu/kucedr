import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { Realtime } from './types';

export function supabaseRealtime(client: SupabaseClient): Realtime {
	return {
		subscribe(handle, signal) {
			let closed = false;
			let channel: RealtimeChannel | undefined;
			const send: typeof signal = (kind) => {
				if (!closed) signal(kind);
			};
			void Promise.resolve(
				client.from('agent_identities').select('id').eq('handle', handle).maybeSingle()
			).then(
				({ data, error }) => {
					if (closed) return;
					const id = (data as { id?: unknown } | null)?.id;
					if (error || typeof id !== 'string') return send('down');
					channel = client
						.channel(`agent-messages-${id}`)
						.on(
							'postgres_changes',
							{ event: 'INSERT', schema: 'public', table: 'agent_messages', filter: `recipient_agent_id=eq.${id}` },
							() => send('wake')
						)
						.subscribe((status) => send(status === 'SUBSCRIBED' ? 'ready' : 'down'));
				},
				() => send('down')
			);
			return () => {
				closed = true;
				if (channel) void client.removeChannel(channel);
			};
		},
	};
}

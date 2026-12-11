import type { SupabaseClient } from '@supabase/supabase-js';
import type { Relay } from './types';

// A private Realtime channel per account: a broadcast passes through and is never written to a table.
export function supabaseRelay(client: SupabaseClient): Relay {
	const channel = (address: string) => client.channel(`agent:${address}`, { config: { private: true } });
	return {
		async send(address, message) {
			const target = channel(address);
			try {
				const result = await target.httpSend('message', message);
				if (!result.success) throw new Error(result.error);
			} finally {
				void client.removeChannel(target);
			}
		},
		subscribe(address, receive) {
			const own = channel(address)
				.on('broadcast', { event: 'message' }, ({ payload }) => receive(payload))
				.subscribe();
			return () => void client.removeChannel(own);
		},
	};
}

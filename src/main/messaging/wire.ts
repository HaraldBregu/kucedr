import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthService } from '../cloud/service';
import { publishedBots } from '../bots/published';
import { emit } from '../events';
import { notifyMessage } from '../notifications/message';
import { session } from '../mask/session';
import { getAgentMessaging } from '../settings_store';
import { setMessaging } from './current';
import { fileLedger } from './ledger';
import { listen } from './listen';
import { osKeystore } from './keystore';
import { createMessaging } from './service';
import { supabaseRealtime } from './realtime';
import { supabaseTransport } from './supabase';
import type { WireMessage } from './types';

const POLL_MS = 60_000;

export function startMessaging(client: SupabaseClient, auth: AuthService, bots: (message: WireMessage) => void): () => void {
	const messaging = createMessaging({
		transport: supabaseTransport(client),
		ledger: fileLedger(),
		keystore: osKeystore,
		enabled: getAgentMessaging,
		signedIn: () => auth.getSignedInUserId() !== undefined,
		hide: (text) => session().hide(text),
		announce: (from, pending) => {
			emit('message.received', 'messaging', { from, pending });
			notifyMessage(pending ? 'request' : 'received', { from });
		},
		bots: publishedBots,
		dispatch: (message) => {
			if (message.kind === 'task') notifyMessage('task', { from: message.from, bot: message.bot ?? '' });
			bots(message);
		},
	});
	setMessaging(messaging);
	const stop = listen({
		realtime: supabaseRealtime(client),
		sync: messaging.sync,
		handle: () => messaging.status().handle,
		active: () => getAgentMessaging() && auth.getSignedInUserId() !== undefined,
		every: POLL_MS,
	});
	return () => {
		stop();
		setMessaging(undefined);
	};
}

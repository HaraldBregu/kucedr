import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthService } from '../cloud/service';
import { emit } from '../events';
import { session } from '../mask/session';
import { getAgentMessaging } from '../settings_store';
import { setMessaging } from './current';
import { fileLedger } from './ledger';
import { osKeystore } from './keystore';
import { createMessaging } from './service';
import { supabaseTransport } from './supabase';

const POLL_MS = 60_000;

export function startMessaging(client: SupabaseClient, auth: AuthService): () => void {
	const messaging = createMessaging({
		transport: supabaseTransport(client),
		ledger: fileLedger(),
		keystore: osKeystore,
		enabled: getAgentMessaging,
		signedIn: () => auth.getSignedInUserId() !== undefined,
		hide: (text) => session().hide(text),
		announce: (from, pending) => emit('message.received', 'messaging', { from, pending }),
	});
	setMessaging(messaging);
	const timer = setInterval(() => void messaging.sync().catch(() => undefined), POLL_MS);
	timer.unref();
	return () => {
		clearInterval(timer);
		setMessaging(undefined);
	};
}

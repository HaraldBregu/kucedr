import type { SupabaseClient } from '@supabase/supabase-js';
import type { BotMessage } from '../../shared/messaging';
import type { AuthService } from '../cloud/service';
import { session } from '../mask/session';
import { getMask } from '../mask/settings';
import { getAgentMessaging } from '../settings_store';
import { setMessaging } from './current';
import { supabaseRelay } from './relay';
import { createMessaging } from './service';

export function startMessaging(client: SupabaseClient, auth: AuthService, bots: (message: BotMessage) => void): () => void {
	const messaging = createMessaging({
		relay: supabaseRelay(client),
		enabled: getAgentMessaging,
		address: () => auth.getSignedInUserId(),
		hide: (text) => session({ ...getMask(), personal: true }).hide(text),
		dispatch: bots,
	});
	setMessaging(messaging);
	messaging.sync();
	const stop = auth.onStateChanged(() => messaging.sync());
	return () => {
		stop();
		setMessaging(undefined);
	};
}

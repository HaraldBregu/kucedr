import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { CloudConfig } from '../config';
import type { AuthStorage } from '../session';
import { SIGN_OUT_MS } from './auth';

export function createSupabaseClient(config: CloudConfig, storage: AuthStorage): SupabaseClient {
	return createClient(config.url, config.publishableKey, {
		auth: {
			autoRefreshToken: true,
			persistSession: true,
			storage,
			detectSessionInUrl: false,
			flowType: 'pkce',
		},
		global: {
			fetch: (input, init) =>
				fetch(
					input,
					String(input).includes('/auth/v1/logout') ? { ...init, signal: AbortSignal.timeout(SIGN_OUT_MS) } : init
				),
		},
	});
}

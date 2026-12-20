import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountUsage } from '../../../shared/auth_types';

export async function accountUsage(client: SupabaseClient): Promise<AccountUsage | null> {
	const { data, error } = await client.rpc('kucedr_account');
	if (error) throw new Error('Could not load your Kucedr usage.');
	return (data as AccountUsage | null) ?? null;
}

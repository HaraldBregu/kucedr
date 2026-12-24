import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountUsage } from '../../../shared/auth_types';
import { phrase } from '../../phrase';

export async function accountUsage(client: SupabaseClient): Promise<AccountUsage | null> {
	const { data, error } = await client.rpc('account');
	if (error) throw new Error(phrase('usageFailed'));
	return (data as AccountUsage | null) ?? null;
}

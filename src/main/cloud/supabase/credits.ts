import { FunctionsHttpError, type SupabaseClient } from '@supabase/supabase-js';
import type { AccountCredits } from '../../../shared/auth_types';
import { phrase } from '../../phrase';

export async function accountCredits(client: SupabaseClient): Promise<AccountCredits | null> {
	const { data, error } = await client.functions.invoke<AccountCredits>('credits', { method: 'GET' });
	if (error instanceof FunctionsHttpError && (error.context as Response).status === 404) return null;
	if (error || !data) throw new Error(phrase('creditsFailed'));
	return data;
}

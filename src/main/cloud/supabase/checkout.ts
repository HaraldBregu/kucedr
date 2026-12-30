import type { SupabaseClient } from '@supabase/supabase-js';
import { phrase } from '../../phrase';

export async function checkout(client: SupabaseClient, pack: string): Promise<string> {
	const { data } = await client.functions.invoke<{ url: string }>('credits', { body: { pack } });
	const url = URL.parse(data?.url ?? '');
	if (url?.origin !== 'https://checkout.stripe.com') throw new Error(phrase('checkoutFailed'));
	return url.href;
}

import { createClient } from 'npm:@supabase/supabase-js@2.116.0';

export function database() {
	const url = Deno.env.get('SUPABASE_URL');
	const key = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
	if (!url || !key) throw new Error('Supabase is not configured');
	return createClient(url, key, { auth: { persistSession: false } });
}

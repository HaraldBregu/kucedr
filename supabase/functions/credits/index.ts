import Stripe from 'npm:stripe@23.4.0';
import { authenticate } from '../_shared/auth.ts';
import { json } from '../_shared/json.ts';
import { PACKS } from './packs.ts';

const TAX_CODE = 'txcd_10105003';

Deno.serve(async (request) => {
	if (request.method !== 'GET' && request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
	let account;
	try {
		account = await authenticate(request);
	} catch {
		return json({ error: 'Sign in to Kucedr to buy credits' }, 401);
	}
	const { ownerId, database, user } = account;
	const key = Deno.env.get('STRIPE_SECRET_KEY');
	try {
		if (request.method === 'GET') {
			const { data, error } = await database
				.from('purchases')
				.select('id,credits,reversed,amount,currency,createdAt:created_at')
				.eq('owner_id', ownerId)
				.order('created_at', { ascending: false })
				.limit(100);
			if (error) throw error;
			return json({ packs: key ? PACKS : [], purchases: data });
		}
		if (!key) return json({ error: 'Credits are not on sale right now' }, 503);
		if (!user.email || !user.email_confirmed_at || user.is_anonymous)
			return json({ error: 'Confirm your email to buy credits' }, 403);
		const { pack: id } = await request.json();
		const pack = PACKS.find((entry) => entry.id === id);
		if (!pack) return json({ error: 'This pack is not on sale' }, 400);
		const back = `${Deno.env.get('SUPABASE_URL')}/functions/v1/stripe-webhook`;
		const session = await new Stripe(key).checkout.sessions.create({
			mode: 'payment',
			line_items: [
				{
					quantity: 1,
					price_data: {
						currency: pack.currency,
						unit_amount: pack.amount,
						tax_behavior: 'inclusive',
						product_data: { name: `Kucedr credits: ${pack.credits.toLocaleString('en')} tokens`, tax_code: TAX_CODE },
					},
				},
			],
			client_reference_id: ownerId,
			metadata: { credits: pack.credits },
			customer_email: user.email,
			payment_intent_data: { receipt_email: user.email },
			success_url: back,
			cancel_url: back,
		});
		return json({ url: session.url });
	} catch (error) {
		console.error('credits:', error instanceof Error ? error.message : error);
		if (error instanceof SyntaxError) return json({ error: 'Invalid request body' }, 400);
		return json({ error: 'Request failed' }, 500);
	}
});

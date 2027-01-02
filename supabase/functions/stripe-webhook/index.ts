import Stripe from 'npm:stripe@23.4.0';
import { json } from '../_shared/json.ts';
import { settle } from './settle.ts';

Deno.serve(async (request) => {
	if (request.method === 'GET') return new Response(null, { status: 303, headers: { location: 'kucedr://credits' } });
	if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
	const key = Deno.env.get('STRIPE_SECRET_KEY');
	const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
	if (!key || !secret) return json({ error: 'Payments are not configured' }, 503);
	const stripe = new Stripe(key);
	let event: Stripe.Event;
	try {
		event = await stripe.webhooks.constructEventAsync(
			await request.text(),
			request.headers.get('stripe-signature') ?? '',
			secret
		);
	} catch (error) {
		console.error('stripe-webhook:', error instanceof Error ? error.message : error);
		return json({ error: 'Invalid event' }, 400);
	}
	try {
		await settle(stripe, event.data.object as Parameters<typeof settle>[1]);
		return json({ received: true });
	} catch (error) {
		console.error('stripe-webhook:', event.type, event.id, error instanceof Error ? error.message : error);
		return json({ error: 'Event not processed' }, 500);
	}
});

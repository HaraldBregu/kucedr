import type Stripe from 'npm:stripe@23.4.0';
import { database } from '../_shared/database.ts';

const WITHDRAWN = ['needs_response', 'under_review', 'appeal_needs_response', 'appeal_under_review', 'lost'];

export async function settle(stripe: Stripe, source: Stripe.Checkout.Session | Stripe.Refund | Stripe.Dispute) {
	const intent = typeof source.payment_intent === 'string' ? source.payment_intent : source.payment_intent?.id;
	if (!intent) return;
	const checkedAt = new Date().toISOString();
	const [session, refunds, disputes] = await Promise.all([
		source.object === 'checkout.session'
			? source
			: stripe.checkout.sessions.list({ payment_intent: intent, limit: 1 }).then(({ data }) => data[0]),
		stripe.refunds.list({ payment_intent: intent, limit: 100 }),
		stripe.disputes.list({ payment_intent: intent, limit: 100 }),
	]);
	const credits = Number(session?.metadata?.credits);
	if (!session?.client_reference_id || !session.amount_total || !credits || session.payment_status !== 'paid') return;

	const refunded = refunds.data
		.filter(({ status }) => status !== 'failed' && status !== 'canceled')
		.reduce((sum, { amount }) => sum + amount, 0);
	const withdrawn = disputes.data.some(
		({ status, payment_method_details: method }) =>
			WITHDRAWN.includes(status) || (status === 'prevented' && method?.card?.case_type === 'resolution')
	);
	const reversed = withdrawn
		? credits
		: Math.min(credits, Math.ceil((credits * refunded) / session.amount_total));

	const purchases = database().from('purchases');
	const { error } = await purchases.upsert(
		{
			id: session.id,
			owner_id: session.client_reference_id,
			payment_intent: intent,
			credits,
			amount: session.amount_total,
			currency: session.currency,
		},
		{ onConflict: 'id', ignoreDuplicates: true }
	);
	if (error) throw error;
	const { error: failed } = await purchases
		.update({ reversed, checked_at: checkedAt })
		.eq('id', session.id)
		.lte('checked_at', checkedAt);
	if (failed) throw failed;
}

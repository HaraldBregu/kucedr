import { authenticate } from '../_shared/auth.ts';
import { json } from '../_shared/json.ts';
import { cost } from './cost.ts';
import { usage } from './usage.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const CREDITS_PER_USD = 1_000_000;
const OPENROUTER = { url: 'https://openrouter.ai/api/v1', key: 'OPENROUTER_API_KEY' };
const OPENAI = { url: 'https://api.openai.com/v1', key: 'OPENAI_API_KEY' };
const IMAGE = { kind: 'image', upstream: OPENAI, models: ['gpt-image-2.6-flare'] };

// Only these models are served, so a client cannot spend credits on a pricier one.
const ROUTES: Record<string, { kind: string; upstream: typeof OPENAI; models: string[] }> = {
	'chat/completions': { kind: 'llm', upstream: OPENROUTER, models: [
			'openai/gpt-5.4-mini',
			'openai/gpt-6-luna',
			'deepseek/deepseek-v4.1-flash-1214',
			'mistralai/mistral-5-nano',
		],
	},
	'audio/speech': { kind: 'tts', upstream: OPENAI, models: ['tts-1-hd'] },
	'audio/transcriptions': { kind: 'stt', upstream: OPENAI, models: ['gpt-4o-mini-transcribe'] },
	'images/generations': IMAGE,
	'images/edits': IMAGE,
};

Deno.serve(async (request) => {
	if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
	const path = new URL(request.url).pathname.replace(/^.*?\/kucedr-ai\//, '');
	const route = ROUTES[path];
	if (!route) return json({ error: 'Not found' }, 404);
	let account;
	try {
		account = await authenticate(request);
	} catch {
		return json({ error: 'Sign in to Kucedr to use this model' }, 401);
	}
	const { ownerId, database } = account;
	try {
		const { data: quota } = await database.rpc('account_of', { p_owner_id: ownerId });
		if (!quota) return json({ error: 'No Kucedr account' }, 403);
		// ponytail: a pre-check only, no reservation; one call can overdraw the last few credits. Reserve/settle if abuse shows up.
		if (quota.remaining <= 0) {
			const resets = new Date(quota.periodEnd).toISOString().slice(0, 10);
			return json({ error: `Monthly Kucedr tokens used up, resets ${resets}` }, 402);
		}

		const headers: Record<string, string> = {
			authorization: `Bearer ${Deno.env.get(route.upstream.key)}`,
		};
		let body: BodyInit;
		let model: unknown;
		let characters = 0;
		if (request.headers.get('content-type')?.includes('multipart/form-data')) {
			const form = await request.formData();
			model = form.get('model');
			body = form;
		} else {
			const input = await request.json();
			model = input.model;
			if (route.kind === 'llm') input.usage = { include: true };
			if (route.kind === 'tts') characters = String(input.input ?? '').length;
			headers['content-type'] = 'application/json';
			body = JSON.stringify(input);
		}
		if (typeof model !== 'string' || !route.models.includes(model))
			return json({ error: 'This model is not available on Kucedr' }, 400);

		const upstream = await fetch(`${route.upstream.url}/${path}`, { method: 'POST', headers, body });
		const responseHeaders = { 'content-type': upstream.headers.get('content-type') ?? 'application/json' };
		if (!upstream.ok || !upstream.body) return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });

		const charge = async (text: string) => {
			const usd = cost(route.kind, usage(text), characters);
			const { error } = await database.from('usage').insert({
				owner_id: ownerId,
				kind: route.kind,
				model,
				credits: Math.ceil(usd * CREDITS_PER_USD),
				cost_micros: Math.round(usd * 1e6),
			});
			if (error) console.error('kucedr-ai: usage not recorded', error.message);
		};
		if (route.kind === 'tts') {
			EdgeRuntime.waitUntil(charge(''));
			return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
		}
		const [client, meter] = upstream.body.tee();
		EdgeRuntime.waitUntil(new Response(meter).text().then(charge));
		return new Response(client, { status: upstream.status, headers: responseHeaders });
	} catch (error) {
		console.error('kucedr-ai:', error instanceof Error ? error.message : error);
		return json({ error: 'Request failed' }, 400);
	}
});

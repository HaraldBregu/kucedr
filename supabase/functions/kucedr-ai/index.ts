import { authenticate } from '../_shared/auth.ts';
import { json } from '../_shared/json.ts';
import { cost } from './cost.ts';
import { usage } from './usage.ts';

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const CREDITS_PER_USD = 1_000_000;
const OPENROUTER = { url: 'https://openrouter.ai/api/v1', key: 'OPENROUTER_API_KEY' };
const OPENAI = { url: 'https://api.openai.com/v1', key: 'OPENAI_API_KEY' };
const IMAGE = { kind: 'image', upstream: OPENAI, models: ['gpt-image-2.6-flare'] };
const REALTIME = { kind: 'realtime', upstream: OPENAI, models: ['gpt-realtime-2.1-mini'] };

// Only these models are served, so a client cannot spend credits on a pricier one.
const ROUTES: Record<string, { kind: string; upstream: typeof OPENAI; models: string[] }> = {
	'chat/completions': {
		kind: 'llm',
		upstream: OPENROUTER,
		models: ['openai/gpt-5.4-mini', 'openai/gpt-6-luna', 'deepseek/deepseek-v4.1-flash-1214', 'mistralai/mistral-5-nano'],
	},
	'audio/speech': { kind: 'tts', upstream: OPENAI, models: ['tts-1-hd'] },
	'audio/transcriptions': { kind: 'stt', upstream: OPENAI, models: ['gpt-4o-mini-transcribe'] },
	'images/generations': IMAGE,
	'images/edits': IMAGE,
	// The app connects to OpenAI with a minted key and sends each response's usage back.
	// ponytail: realtime usage is self-reported, so a modified app can skip it for up to one 60-minute session per key.
	// Relay the socket instead once the plan's wall-clock limit allows sessions that long.
	'realtime/client_secrets': REALTIME,
	'realtime/usage': REALTIME,
};

Deno.serve(async (request) => {
	if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
	const path = new URL(request.url).pathname.replace(/^.*?\/kucedr-ai\//, '');
	const route = ROUTES[path];
	if (!route) return json({ error: 'Not found' }, 404);
	const upstreamKey = Deno.env.get(route.upstream.key);
	if (!upstreamKey) return json({ error: 'Kucedr models are not available right now' }, 503);
	let account;
	try {
		account = await authenticate(request);
	} catch {
		return json({ error: 'Sign in to Kucedr to use this model' }, 401);
	}
	const { ownerId, database, user } = account;
	if (!user.email_confirmed_at || user.is_anonymous) return json({ error: 'Confirm your email to use Kucedr models' }, 403);
	try {
		const { data: quota, error: quotaError } = await database.rpc('account_of', { p_owner_id: ownerId });
		if (quotaError) throw quotaError;
		if (!quota) return json({ error: 'No Kucedr account' }, 403);
		// ponytail: a pre-check only, no reservation; one call can overdraw the last few credits. Reserve/settle if abuse shows up.
		if (quota.remaining <= 0 && path !== 'realtime/usage') {
			const resets = new Date(quota.periodEnd).toISOString().slice(0, 10);
			return json({ error: `Monthly Kucedr tokens used up, resets ${resets}` }, 402);
		}

		const headers: Record<string, string> = {
			authorization: `Bearer ${upstreamKey}`,
		};
		let body: BodyInit;
		let model: unknown;
		let characters = 0;
		let reported: unknown;
		// deno-lint-ignore no-explicit-any
		const charge = async (used: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
			if (!used && route.kind !== 'tts') console.error('kucedr-ai: no usage reported, charged 0', route.kind, model, ownerId);
			const usd = cost(route.kind, used, characters);
			const { error } = await database.from('usage').insert({
				owner_id: ownerId,
				kind: route.kind,
				model,
				credits: Math.ceil(usd * CREDITS_PER_USD),
				cost_micros: Math.round(usd * 1e6),
			});
			if (error) console.error('kucedr-ai: usage not recorded', error.message);
		};
		if (request.headers.get('content-type')?.includes('multipart/form-data')) {
			const form = await request.formData();
			model = form.get('model');
			form.delete('n');
			// The meter reads usage from a JSON body; text, srt and vtt replies carry none.
			if (route.kind === 'stt') form.set('response_format', 'json');
			body = form;
		} else {
			const input = await request.json();
			model = input.model;
			reported = input.usage;
			// Fallback models, provider routing, plugins and several choices would spend past the allowlist and the quota check.
			for (const field of ['models', 'route', 'provider', 'plugins', 'n']) delete input[field];
			if (route.kind === 'llm') input.usage = { include: true };
			if (route.kind === 'tts') characters = String(input.input ?? '').length;
			headers['content-type'] = 'application/json';
			body = JSON.stringify(
				path === 'realtime/client_secrets'
					? { expires_after: { anchor: 'created_at', seconds: 60 }, session: { type: 'realtime', model } }
					: input
			);
		}
		if (typeof model !== 'string' || !route.models.includes(model))
			return json({ error: 'This model is not available on Kucedr' }, 400);
		if (path === 'realtime/usage') {
			await charge(reported);
			return json({ recorded: true });
		}

		const upstream = await fetch(`${route.upstream.url}/${path}`, { method: 'POST', headers, body });
		const responseHeaders = { 'content-type': upstream.headers.get('content-type') ?? 'application/json' };
		if (!upstream.ok || !upstream.body) {
			console.error('kucedr-ai: upstream', route.upstream.url, upstream.status);
			// The upstream key's own refusals and limits are the operator's, not the user's.
			if ([401, 402, 403].includes(upstream.status)) return json({ error: 'Kucedr models are not available right now' }, 503);
			return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
		}

		if (path === 'realtime/client_secrets') return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
		if (route.kind === 'tts') {
			EdgeRuntime.waitUntil(charge(undefined));
			return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
		}
		const [meter, client] = upstream.body.tee();
		EdgeRuntime.waitUntil((async () => {
			const decoder = new TextDecoder();
			let text = '';
			for await (const chunk of meter) text += decoder.decode(chunk, { stream: true });
			await charge(usage(text + decoder.decode()));
		})().catch((error) => console.error('kucedr-ai: reply not metered', error instanceof Error ? error.message : error)));
		return new Response(client, { status: upstream.status, headers: responseHeaders });
	} catch (error) {
		console.error('kucedr-ai:', error instanceof Error ? error.message : error);
		if (error instanceof SyntaxError) return json({ error: 'Invalid request body' }, 400);
		return json({ error: 'Request failed' }, 500);
	}
});

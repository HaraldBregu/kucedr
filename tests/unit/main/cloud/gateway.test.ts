import { readFileSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { json } from '../../../../supabase/functions/_shared/json';
import { cost } from '../../../../supabase/functions/kucedr-ai/cost';
import { usage } from '../../../../supabase/functions/kucedr-ai/usage';

const file = path.join(__dirname, '../../../../supabase/functions/kucedr-ai/index.ts');
const upstream = jest.fn<Promise<Response>, [string, { body: FormData | string }]>();
const held: number[] = [];
const waiting: Promise<unknown>[] = [];
let serve!: (request: Request) => Promise<Response>;

const database = {
	rpc: async () => ({ data: { remaining: 1000, periodEnd: '2027-01-01T00:00:00Z' } }),
	from: () => ({
		insert: () => ({ select: () => ({ single: async () => ({ data: { id: held.push(held.length + 1) } }) }) }),
		update: () => ({ eq: async () => ({}) }),
		delete: () => ({ eq: async (_column: string, id: number) => (held.splice(held.indexOf(id), 1), {}) }),
	}),
};

beforeAll(() => {
	const modules: Record<string, object> = {
		'../_shared/auth.ts': { authenticate: async () => ({ ownerId: 'ada', database, user: { email_confirmed_at: '2026-01-01' } }) },
		'../_shared/json.ts': { json },
		'./cost.ts': { cost },
		'./usage.ts': { usage },
	};
	const { outputText } = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
	const Deno = { serve: (handler: typeof serve) => void (serve = handler), env: { get: () => 'upstream-key' } };
	new Function('require', 'exports', 'Deno', 'EdgeRuntime', 'fetch', outputText)((name: string) => modules[name], {}, Deno, { waitUntil: (work: Promise<unknown>) => void waiting.push(work) }, upstream);
	jest.spyOn(console, 'error').mockImplementation();
});
beforeEach(() => {
	held.length = 0;
	upstream.mockResolvedValue(new Response('{"text":"hi"}', { headers: { 'content-type': 'application/json' } }));
});
afterEach(() => Promise.all(waiting.splice(0)));
afterAll(() => jest.restoreAllMocks());

const ask = (route: string, body: FormData | string): Promise<Response> => serve(new Request(`https://kucedr.example/functions/v1/kucedr-ai/${route}`, { method: 'POST', body }));
const form = (...models: string[]): FormData => {
	const made = new FormData();
	for (const model of models) made.append('model', model);
	made.append('file', new Blob(['x']), 'a.wav');
	return made;
};

it('sends on only the model it checked', async () => {
	await expect(ask('audio/transcriptions', form('gpt-4o-mini-transcribe', 'gpt-4o-transcribe'))).resolves.toMatchObject({ status: 200 });
	const [[url, { body }]] = upstream.mock.calls;
	expect(url).toBe('https://api.openai.com/v1/audio/transcriptions');
	expect((body as FormData).getAll('model')).toEqual(['gpt-4o-mini-transcribe']);
	expect((body as FormData).has('file')).toBe(true);
	await expect(ask('audio/transcriptions', form('gpt-4o-transcribe', 'gpt-4o-mini-transcribe'))).resolves.toMatchObject({ status: 400 });
	expect(upstream).toHaveBeenCalledTimes(1);
});

it('takes a form only where files are sent, so no field of a chat goes unchecked', async () => {
	for (const [route, model] of [['chat/completions', 'openai/gpt-5.4-mini'], ['audio/speech', 'tts-1-hd'], ['realtime/client_secrets', 'gpt-realtime-2.1-mini']])
		expect([route, (await ask(route, form(model))).status]).toEqual([route, 400]);
	expect(upstream).not.toHaveBeenCalled();
	await expect(ask('images/edits', form('gpt-image-2.6-flare'))).resolves.toMatchObject({ status: 200 });
});

it.each([401, 402, 403, 429])('keeps to itself that its own key was refused with %i, and charges nothing', async (status) => {
	upstream.mockResolvedValue(new Response('{"error":{"message":"Rate limit of org-123"}}', { status }));
	const reply = await ask('chat/completions', JSON.stringify({ model: 'openai/gpt-5.4-mini', messages: [] }));
	expect([reply.status, await reply.json()]).toEqual([503, { error: 'Kucedr models are not available right now' }]);
	expect(held).toEqual([]);
});

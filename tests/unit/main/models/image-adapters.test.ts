jest.mock('node:timers/promises', () => ({
	setTimeout: async (_ms: number, _value: unknown, options?: { signal?: AbortSignal }) => options?.signal?.throwIfAborted(),
}));

import {
	generateImage,
	ImageProviderAuthError,
	ImageProviderRequestError,
	ImageProviderUnsupportedError,
} from '../../../../src/main/models/adapters/tti';
import { base64, FakeProvider, file, model } from './provider';

const API = 'https://api.maker.test/v1';
const FILE = 'https://files.maker.test/image.png';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]).toString('base64');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0]).toString('base64');
const source = { base64: base64('mine'), mimeType: 'image/png' as const };

type Case = {
	metadata?: object;
	key?: string;
	options?: Record<string, unknown>;
	submit: string;
	auth: [string, RegExp];
	body: unknown;
	edit: unknown;
	editAt?: string;
	answers: unknown[];
	next?: [string, unknown[]];
	link: boolean;
	empty: unknown;
};

const bearer: [string, RegExp] = ['authorization', /^Bearer key$/];
const inline = [{ candidates: [{ content: { parts: [{ text: 'Here.' }, { inlineData: { mimeType: 'image/jpeg', data: JPEG } }] } }] }];
const cases: Record<string, Case> = {
	images: {
		options: { size: '1024x1024' },
		submit: `${API}/images/generations`,
		auth: bearer,
		body: { model: 'model-1', prompt: 'a fox', size: '1024x1024', n: 1 },
		editAt: `${API}/images/edits`,
		edit: { model: 'model-1', prompt: 'a fox', size: '1024x1024', n: '1', image: `image/png ${source.base64}` },
		answers: [{ data: [{ b64_json: JPEG }] }],
		link: false,
		empty: { data: [] },
	},
	'images-url': {
		options: { width: 512 },
		submit: `${API}/images/generations`,
		auth: bearer,
		body: { model: 'model-1', prompt: 'a fox', width: 512 },
		edit: undefined,
		answers: [{ data: [{ url: FILE }] }],
		link: true,
		empty: { data: [{}] },
	},
	'generate-content': {
		options: { aspectRatio: '1:1' },
		submit: `${API}/models/model-1:generateContent`,
		auth: ['x-goog-api-key', /^key$/],
		body: {
			contents: [{ parts: [{ text: 'a fox' }] }],
			generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } },
		},
		edit: {
			contents: [{ parts: [{ inlineData: { mimeType: 'image/png', data: source.base64 } }, { text: 'a fox' }] }],
			generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } },
		},
		answers: inline,
		link: false,
		empty: { candidates: [{ content: { parts: [{ text: 'I cannot.' }] } }] },
	},
	'polling-url': {
		metadata: { endpoint: 'flux-{model}' },
		options: { width: 512 },
		submit: `${API}/flux-model-1`,
		auth: ['x-key', /^key$/],
		body: { prompt: 'a fox', width: 512 },
		edit: { prompt: 'a fox', width: 512, input_image: source.base64 },
		answers: [{ id: 'p1', polling_url: 'https://eu.maker.test/get?id=p1' }],
		next: ['https://eu.maker.test/get?id=p1', [{ status: 'Pending' }, { status: 'Ready', result: { sample: FILE } }]],
		link: true,
		empty: { id: 'p1', polling_url: 'https://eu.maker.test/get?id=p1' },
	},
	'polling-url-references': {
		options: { images: ['b'] },
		submit: `${API}/model-1`,
		auth: ['x-key', /^key$/],
		body: { prompt: 'a fox', images: ['b'] },
		edit: { prompt: 'a fox', images: [source.base64, 'b'] },
		answers: [{ id: 'p 2' }],
		next: [`${API}/get_result?id=p%202`, [{ status: 'Pending' }, { status: 'Ready', result: { sample: FILE } }]],
		link: true,
		empty: { id: 'p 2' },
	},
	'api-key': {
		metadata: { endpoint: '/ideogram/{model}', promptField: 'text_prompt' },
		options: { colors: ['red'] },
		submit: `${API}/ideogram/model-1`,
		auth: ['api-key', /^key$/],
		body: { text_prompt: 'a fox', colors: ['red'] },
		edit: { text_prompt: 'a fox', colors: '["red"]', images: `image/png ${source.base64}` },
		answers: [{ data: [{ url: FILE }] }],
		link: true,
		empty: { data: [] },
	},
	'image-request': {
		options: { aspect_ratio: '1x1' },
		submit: `${API}/generate`,
		auth: ['api-key', /^key$/],
		body: { image_request: { prompt: 'a fox', model: 'model-1', aspect_ratio: '1x1' } },
		edit: undefined,
		answers: [{ data: [{ url: FILE }] }],
		link: true,
		empty: {},
	},
	'jwt-task': {
		key: 'access:secret',
		options: { n: 1 },
		submit: `${API}/v1/images/generations`,
		auth: ['authorization', /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/],
		body: { n: 1, model_name: 'model-1', prompt: 'a fox' },
		edit: { n: 1, model_name: 'model-1', prompt: 'a fox', image: source.base64 },
		answers: [{ code: 0, data: { task_id: 'j1', task_status: 'submitted' } }],
		next: [
			`${API}/v1/images/generations/j1`,
			[{ code: 0, data: { task_id: 'j1', task_status: 'processing' } }, { code: 0, data: { task_id: 'j1', task_status: 'succeed', task_result: { images: [{ url: FILE }] } } }],
		],
		link: true,
		empty: { code: 0, data: {} },
	},
	'jwt-task-image-list': {
		key: 'access:secret',
		metadata: { endpoint: '/v1/images/omni-image' },
		submit: `${API}/v1/images/omni-image`,
		auth: ['authorization', /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/],
		body: { model_name: 'model-1', prompt: 'a fox' },
		edit: { model_name: 'model-1', prompt: 'a fox', image_list: [{ image: source.base64 }] },
		answers: [{ code: 0, data: { task_id: 'j1', task_status: 'succeed', task_result: { images: [{ url: FILE }] } } }],
		link: true,
		empty: { code: 1301, message: 'Risk control.' },
	},
	'image-generation': {
		options: { aspect_ratio: '1:1' },
		submit: `${API}/image_generation`,
		auth: bearer,
		body: { aspect_ratio: '1:1', model: 'model-1', prompt: 'a fox', response_format: 'url' },
		edit: {
			aspect_ratio: '1:1',
			model: 'model-1',
			prompt: 'a fox',
			response_format: 'url',
			subject_reference: [{ type: 'character', image_file: `data:image/png;base64,${source.base64}` }],
		},
		answers: [{ data: { image_urls: [FILE] }, base_resp: { status_code: 0 } }],
		link: true,
		empty: { base_resp: { status_code: 1026, status_msg: 'Sensitive words.' } },
	},
	generations: {
		options: { aspect_ratio: '1:1' },
		submit: `${API}/generations/image`,
		auth: bearer,
		body: { prompt: 'a fox', model: 'model-1', aspect_ratio: '1:1' },
		edit: undefined,
		answers: [{ id: 'g1' }],
		next: [`${API}/generations/g1`, [{ state: 'dreaming' }, { state: 'completed', assets: { image: FILE } }]],
		link: true,
		empty: {},
	},
	'multimodal-generation': {
		options: { size: '1024*1024', image: 'https://i.test/ref.png' },
		submit: `${API}/services/aigc/multimodal-generation/generation`,
		auth: bearer,
		body: {
			model: 'model-1',
			input: { messages: [{ role: 'user', content: [{ image: 'https://i.test/ref.png' }, { text: 'a fox' }] }] },
			parameters: { size: '1024*1024' },
		},
		edit: {
			model: 'model-1',
			input: { messages: [{ role: 'user', content: [{ image: `data:image/png;base64,${source.base64}` }, { image: 'https://i.test/ref.png' }, { text: 'a fox' }] }] },
			parameters: { size: '1024*1024' },
		},
		answers: [{ output: { choices: [{ message: { content: [{ image: FILE }] } }] } }],
		link: true,
		empty: { output: { choices: [] } },
	},
	'form-image': {
		metadata: { endpoint: 'stable-image/{model}' },
		options: { seed: 3, extra: { no: 1 } },
		submit: `${API}/stable-image/model-1`,
		auth: bearer,
		body: { prompt: 'a fox', seed: '3' },
		edit: undefined,
		answers: [{ image: JPEG }],
		link: false,
		empty: { finish_reason: 'CONTENT_FILTERED' },
	},
};
const rows = Object.entries(cases);
const generate = (protocol: string, row: Partial<Case>, image?: typeof source, metadata: object = {}) =>
	generateImage({
		model: model(protocol, API, { ...row.metadata, ...metadata }),
		apiKey: row.key ?? 'key',
		prompt: 'a fox',
		source: image,
		options: row.options,
	});
const settle = async <T>(work: Promise<T>): Promise<T> => {
	work.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(20_000);
	return work;
};
const served = ({ submit, editAt, answers, next }: Case, edit = false): Record<string, unknown[]> => ({
	[edit && editAt ? editAt : submit]: structuredClone(answers),
	...(next ? { [next[0]]: structuredClone(next[1]) } : {}),
	[FILE]: [file('picture', 'image/webp')],
});

beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }));
afterEach(() => {
	jest.useRealTimers();
	jest.restoreAllMocks();
});

it.each(rows)('%s: sends the prompt and brings the picture back without giving the key to others', async (protocol, row) => {
	const provider = new FakeProvider(served(row));

	await expect(settle(generate(protocol, row))).resolves.toEqual(
		row.link ? { base64: base64('picture'), mimeType: 'image/webp' } : { base64: JPEG, mimeType: 'image/jpeg' }
	);

	expect(provider.sent[0]).toMatchObject({ url: row.submit, method: 'POST' });
	expect(provider.sent[0].body).toEqual(row.body);
	const [header, value] = row.auth;
	const own = row.link ? provider.sent.slice(0, -1) : provider.sent;
	for (const { url, headers } of own) expect([url, headers.get(header)]).toEqual([url, expect.stringMatching(value)]);
	if (row.link) expect([...(provider.sent.at(-1)?.headers.keys() ?? [])]).toEqual([]);
});

it.each(rows)('%s: sends a picture to change only to a model that takes one', async (protocol, row) => {
	const provider = new FakeProvider(served(row, true));

	await expect(settle(generate(protocol, row, source))).rejects.toBeInstanceOf(ImageProviderUnsupportedError);
	expect(provider.sent).toEqual([]);
	if (!row.edit) return;
	await settle(generate(protocol, row, source, { promptAttachments: [{ kind: 'image' }] }));
	expect(provider.sent[0].url).toBe(row.editAt ?? row.submit);
	expect(provider.sent[0].body).toEqual(row.edit);
});

it.each(rows)('%s: tells a refused key from a failed request and an answer without a picture', async (protocol, row) => {
	const failing = row.next ? { [row.next[0]]: [{ status: 'Error', state: 'failed', code: 5, message: 'No.' }] } : {};
	new FakeProvider({ [row.submit]: [new Response('no', { status: 403 }), new Response('slow down', { status: 429 }), row.empty], ...failing });

	await expect(settle(generate(protocol, row))).rejects.toBeInstanceOf(ImageProviderAuthError);
	await expect(settle(generate(protocol, row))).rejects.toThrow(/429.*slow down/);
	await expect(settle(generate(protocol, row))).rejects.toBeInstanceOf(ImageProviderRequestError);
});

it.each(rows)('%s: asks nobody without a key', async (protocol, row) => {
	const provider = new FakeProvider({});

	await expect(settle(generate(protocol, { ...row, key: '' }))).rejects.toBeInstanceOf(ImageProviderAuthError);
	expect(provider.sent).toEqual([]);
});

it('ends a generation that the provider gave up on', async () => {
	const { submit, answers, next } = cases['polling-url'];
	const failed = cases.generations;
	new FakeProvider({
		[submit]: answers,
		[next?.[0] ?? '']: [{ status: 'Pending' }, { status: 'Error' }, { status: 'Ready', result: { sample: FILE } }],
		[failed.submit]: failed.answers,
		[failed.next?.[0] ?? '']: [{ state: 'failed', failure_reason: 'Not safe.' }],
	});

	await expect(settle(generate('polling-url', cases['polling-url']))).rejects.toBeInstanceOf(ImageProviderRequestError);
	await expect(settle(generate('generations', failed))).rejects.toThrow('Not safe.');
});

it.each(['Request Moderated', 'Content Moderated'])('ends a generation at once when the provider answers %s, and says so', async (status) => {
	const row = cases['polling-url'];
	const provider = new FakeProvider({ [row.submit]: structuredClone(row.answers), [row.next?.[0] ?? '']: Array(200).fill({ status }) });

	const work = generate('polling-url', row);
	work.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(300_000);

	await expect(work).rejects.toThrow(status);
	expect(provider.sent).toHaveLength(2);
});

it.each(rows.filter(([, { link }]) => link))('%s: keeps asking for an ordered picture while a check or the download fails for a moment, and orders it once', async (protocol, row) => {
	const answers = served(row);
	const passing = (): unknown[] => [new Response('busy', { status: 503 }), new TypeError('fetch failed')];
	const provider = new FakeProvider({
		...answers,
		...(row.next ? { [row.next[0]]: [...passing(), ...answers[row.next[0]]] } : {}),
		[FILE]: [...passing(), ...answers[FILE]],
	});

	await expect(settle(generate(protocol, row))).resolves.toEqual({ base64: base64('picture'), mimeType: 'image/webp' });
	expect(provider.sent.filter(({ url }) => url === row.submit)).toHaveLength(1);
});

it.each(rows)('%s: places an order that failed only once', async (protocol, row) => {
	const provider = new FakeProvider({ [row.submit]: [new Response('busy', { status: 503 }), new TypeError('fetch failed'), ...structuredClone(row.answers)] });

	await expect(settle(generate(protocol, row))).rejects.toThrow(/503.*busy/);
	expect(provider.sent).toHaveLength(1);
	await expect(settle(generate(protocol, row))).rejects.toThrow('fetch failed');
	expect(provider.sent).toHaveLength(2);
});

it('tells when the finished picture cannot be downloaded', async () => {
	const row = cases['images-url'];
	new FakeProvider({ [row.submit]: row.answers, [FILE]: [new Response('gone', { status: 410 })] });

	await expect(settle(generate('images-url', row))).rejects.toThrow('410');
});

it('reads the kind of a picture from its first bytes', async () => {
	const kinds = { [PNG]: 'image/png', [JPEG]: 'image/jpeg', [base64('RIFF....WEBP')]: 'image/webp', [base64('GIF89a')]: 'image/gif' };
	for (const [picture, mimeType] of Object.entries(kinds)) {
		new FakeProvider({ [`${API}/images/generations`]: [{ data: [{ b64_json: picture }] }] });
		await expect(settle(generate('images', {}))).resolves.toEqual({ base64: picture, mimeType });
		jest.restoreAllMocks();
	}
});

it('takes a picture or its address from the maker library of a provider', async () => {
	const submit = `${API}/images/generations`;
	const provider = new FakeProvider({
		[submit]: [{ data: [{ b64_json: JPEG }] }, { data: [{ url: FILE }] }, new Response('{}', { status: 401 }), { data: [] }],
		[FILE]: [file('picture', 'image/webp')],
	});
	const run = () => settle(generate('images-sdk', { options: { size: '512x512' } }));

	await expect(run()).resolves.toEqual({ base64: JPEG, mimeType: 'image/jpeg' });
	expect(provider.sent[0].body).toEqual({ model: 'model-1', prompt: 'a fox', response_format: 'b64_json', size: '512x512' });
	expect(provider.sent[0].headers.get('authorization')).toBe('Bearer key');
	await expect(run()).resolves.toEqual({ base64: base64('picture'), mimeType: 'image/webp' });
	await expect(run()).rejects.toBeInstanceOf(ImageProviderAuthError);
	await expect(run()).rejects.toBeInstanceOf(ImageProviderRequestError);
});

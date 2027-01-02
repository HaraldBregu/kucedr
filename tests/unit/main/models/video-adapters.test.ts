jest.mock('node:timers/promises', () => ({
	setTimeout: async (_ms: number, _value: unknown, options?: { signal?: AbortSignal }) => options?.signal?.throwIfAborted(),
}));

import crypto from 'node:crypto';
import { generateVideo, VideoProviderAuthError, VideoProviderRequestError, VideoProviderUnsupportedError } from '../../../../src/main/models/adapters/ttv';
import { base64, FakeProvider, file, model } from './provider';

const API = 'https://api.maker.test/v1';
const FILE = 'https://files.maker.test/video.mp4';

type Case = {
	metadata?: object;
	key?: string;
	options?: Record<string, unknown>;
	submit: string;
	auth: [string, RegExp];
	body: Record<string, unknown>;
	accepted: unknown;
	status: string;
	pending: unknown;
	done: unknown;
	failed: unknown;
	why: string;
	more?: Record<string, unknown[]>;
	downloadHeader?: string;
};

const bearer: [string, RegExp] = ['authorization', /^Bearer key$/];
const cases: Record<string, Case> = {
	videos: {
		options: { duration: 6 },
		submit: `${API}/videos/generations`,
		auth: bearer,
		body: { model: 'model-1', prompt: 'a fox', duration: 6 },
		accepted: { request_id: 'r1' },
		status: `${API}/videos/r1`,
		pending: { status: 'pending' },
		done: { status: 'done', video: { url: FILE } },
		failed: { status: 'expired', error: 'Too old.' },
		why: 'Too old.',
	},
	'videos-async': {
		options: { quality: 'speed' },
		submit: `${API}/videos/generations`,
		auth: bearer,
		body: { model: 'model-1', prompt: 'a fox', quality: 'speed' },
		accepted: { id: 't1' },
		status: `${API}/async-result/t1`,
		pending: { task_status: 'PROCESSING' },
		done: { task_status: 'SUCCESS', video_result: [{ url: FILE }] },
		failed: { task_status: 'FAIL' },
		why: 'generation failed',
	},
	'polling-url': {
		metadata: { endpoint: 'video-{model}' },
		options: { width: 640 },
		submit: `${API}/video-model-1`,
		auth: ['x-key', /^key$/],
		body: { mode: 't2v', prompt: 'a fox', width: 640 },
		accepted: { id: 'p1', polling_url: 'https://eu.maker.test/result?id=p1' },
		status: 'https://eu.maker.test/result?id=p1',
		pending: { status: 'Pending' },
		done: { status: 'Ready', result: { sample: FILE } },
		failed: { status: 'Content Moderated' },
		why: 'Content Moderated',
	},
	'long-running': {
		options: { aspectRatio: '16:9', image: { bytesBase64Encoded: 'YQ==' } },
		submit: `${API}/models/model-1:predictLongRunning`,
		auth: ['x-goog-api-key', /^key$/],
		body: { instances: [{ prompt: 'a fox', image: { bytesBase64Encoded: 'YQ==' } }], parameters: { aspectRatio: '16:9' } },
		accepted: { name: 'operations/o1' },
		status: `${API}/operations/o1`,
		pending: { name: 'operations/o1' },
		done: { done: true, response: { generateVideoResponse: { generatedSamples: [{ video: { uri: FILE } }] } } },
		failed: { done: true, error: { message: 'Not allowed.' } },
		why: 'Not allowed.',
		downloadHeader: 'x-goog-api-key',
	},
	task: {
		options: { duration: 5 },
		submit: `${API}/text-to-video/model-1`,
		auth: bearer,
		body: { prompt: 'a fox', duration: 5 },
		accepted: { data: { id: 'k1', status: 'submitted' } },
		status: `${API}/tasks?task_ids=k1`,
		pending: { data: [{ id: 'k1', status: 'processing' }] },
		done: { data: [{ id: 'k1', status: 'succeeded', outputs: [{ type: 'video', url: FILE }] }] },
		failed: { data: [{ id: 'k1', status: 'failed', message: 'Bad prompt.' }] },
		why: 'Bad prompt.',
	},
	'jwt-task': {
		key: 'access:secret',
		options: { mode: 'pro' },
		submit: `${API}/v1/videos/text2video`,
		auth: ['authorization', /^Bearer [\w-]+\.[\w-]+\.[\w-]+$/],
		body: { model_name: 'model-1', prompt: 'a fox', mode: 'pro' },
		accepted: { data: { task_id: 'j1' } },
		status: `${API}/v1/videos/text2video/j1`,
		pending: { data: { task_status: 'processing' } },
		done: { data: { task_status: 'succeed', task_result: { videos: [{ url: FILE }] } } },
		failed: { data: { task_status: 'failed', task_status_msg: 'Risk control.' } },
		why: 'Risk control.',
	},
	generations: {
		options: { loop: true },
		submit: `${API}/generations`,
		auth: bearer,
		body: { model: 'model-1', prompt: 'a fox', loop: true },
		accepted: { id: 'g1' },
		status: `${API}/generations/g1`,
		pending: { state: 'dreaming' },
		done: { state: 'completed', assets: { video: FILE } },
		failed: { state: 'failed', failure_reason: 'Not safe.' },
		why: 'Not safe.',
	},
	'video-generation': {
		options: { duration: 6 },
		submit: `${API}/video_generation`,
		auth: bearer,
		body: { model: 'model-1', prompt: 'a fox', duration: 6 },
		accepted: { task_id: 'm1' },
		status: `${API}/query/video_generation?task_id=m1`,
		pending: { status: 'Processing' },
		done: { status: 'Success', file_id: 'f1' },
		failed: { status: 'Fail', base_resp: { status_msg: 'Sensitive words.' } },
		why: 'Sensitive words.',
		more: { [`${API}/files/retrieve?file_id=f1`]: [{ file: { download_url: FILE } }] },
	},
	'video-generation-content': {
		options: { duration: 10, content: [{ type: 'text', text: 'other' }, { type: 'image_url', image_url: { url: 'https://i.test/a.png' } }] },
		submit: `${API}/video_generation`,
		auth: bearer,
		body: {
			model: 'model-1',
			resolution: '768P',
			duration: 10,
			ratio: '16:9',
			content: [{ type: 'text', text: 'a fox' }, { type: 'image_url', image_url: { url: 'https://i.test/a.png' } }],
		},
		accepted: { task_id: 'm/1' },
		status: `${API}/query/video_generation/m%2F1`,
		pending: { task: { status: 'running' } },
		done: { task: { status: 'succeeded', content: { url: FILE } } },
		failed: { task: { status: 'cancelled', error: { message: 'Stopped.' } } },
		why: 'Stopped.',
	},
	jobs: {
		metadata: { endpoint: 'text-to-video/{model}' },
		options: { duration_s: 8 },
		submit: `${API}/media/text-to-video/model-1`,
		auth: ['x-api-key', /^key$/],
		body: { resolution: '720p', duration_s: 8, prompt: 'a fox' },
		accepted: { id: 'job 1' },
		status: `${API}/media/jobs/job%201`,
		pending: { status: 'queued' },
		done: { status: 'completed', output: { video: { url: FILE } } },
		failed: { status: 'failed', error: { message: 'No credits.' } },
		why: 'No credits.',
	},
	'video-synthesis': {
		options: { size: '1280*720', media: [{ type: 'image' }] },
		submit: `${API}/services/aigc/video-generation/video-synthesis`,
		auth: bearer,
		body: { model: 'model-1', input: { prompt: 'a fox', media: [{ type: 'image' }] }, parameters: { size: '1280*720' } },
		accepted: { output: { task_id: 's1', task_status: 'PENDING' } },
		status: `${API}/tasks/s1`,
		pending: { output: { task_status: 'RUNNING' } },
		done: { output: { task_status: 'SUCCEEDED', video_url: FILE } },
		failed: { output: { task_status: 'FAILED', message: 'Input too long.' } },
		why: 'Input too long.',
	},
	'versioned-tasks': {
		options: { duration: 10 },
		submit: `${API}/text_to_video`,
		auth: bearer,
		body: { model: 'model-1', promptText: 'a fox', ratio: '1280:720', duration: 10 },
		accepted: { id: 'v1' },
		status: `${API}/tasks/v1`,
		pending: { status: 'RUNNING' },
		done: { status: 'SUCCEEDED', output: [FILE] },
		failed: { status: 'FAILED', failure: 'Content policy.' },
		why: 'Content policy.',
	},
};
const rows = Object.entries(cases);
const generate = (protocol: string, { metadata, options, key = 'key' }: Partial<Case>, signal?: AbortSignal) =>
	generateVideo({ model: model(protocol, API, metadata), apiKey: key, prompt: 'a fox', options, signal });

beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'queueMicrotask', 'setImmediate'] }));
afterEach(() => {
	jest.useRealTimers();
	jest.restoreAllMocks();
});

const settle = async <T>(work: Promise<T>): Promise<T> => {
	work.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(20_000);
	return work;
};

it.each(rows)('%s: sends the prompt, waits for the video and downloads it without the key', async (protocol, row) => {
	const provider = new FakeProvider({
		[row.submit]: [row.accepted],
		[row.status]: [row.pending, row.pending, row.done],
		...structuredClone(row.more),
		[FILE]: [file('the video', 'video/webm')],
	});

	await expect(settle(generate(protocol, row))).resolves.toEqual({ base64: base64('the video'), mimeType: 'video/webm' });

	const [submit, ...rest] = provider.sent;
	expect(submit).toMatchObject({ url: row.submit, method: 'POST', body: row.body });
	const [header, value] = row.auth;
	for (const { url, headers } of provider.sent.slice(0, -1)) expect([url, headers.get(header)]).toEqual([url, expect.stringMatching(value)]);
	expect(rest.filter(({ url }) => url === row.status)).toHaveLength(3);
	expect([...(rest.at(-1)?.headers.keys() ?? [])]).toEqual(row.downloadHeader ? [row.downloadHeader] : []);
});

it.each(rows)('%s: tells why a generation failed and stops asking', async (protocol, row) => {
	const provider = new FakeProvider({ [row.submit]: [row.accepted], [row.status]: [row.pending, row.failed, row.done] });

	await expect(settle(generate(protocol, row))).rejects.toThrow(row.why);
	expect(provider.sent.filter(({ url }) => url === row.status)).toHaveLength(2);
});

it.each(['Error', 'Failed', 'Request Moderated'])('ends a generation at once when the provider says %s', async (status) => {
	const row = cases['polling-url'];
	const provider = new FakeProvider({ [row.submit]: [row.accepted], [row.status]: [{ status }, row.done] });

	await expect(settle(generate('polling-url', row))).rejects.toThrow(status);
	expect(provider.sent.filter(({ url }) => url === row.status)).toHaveLength(1);
});

it.each(rows)('%s: refuses an answer without a task and a refused key', async (protocol, row) => {
	new FakeProvider({ [row.submit]: [{}, new Response('no', { status: 401 }), new Response('slow down', { status: 429 })] });

	await expect(settle(generate(protocol, row))).rejects.toBeInstanceOf(VideoProviderRequestError);
	await expect(settle(generate(protocol, row))).rejects.toBeInstanceOf(VideoProviderAuthError);
	await expect(settle(generate(protocol, row))).rejects.toThrow(/429.*slow down/);
});

it.each(rows)('%s: asks nobody without a key', async (protocol, row) => {
	const provider = new FakeProvider({});

	await expect(settle(generate(protocol, { ...row, key: '' }))).rejects.toBeInstanceOf(VideoProviderAuthError);
	expect(provider.sent).toEqual([]);
});

it.each(rows)('%s: stops when the user stops', async (protocol, row) => {
	const controller = new AbortController();
	const provider = new FakeProvider({ [row.submit]: [row.accepted], [row.status]: Array(9).fill(row.pending) });
	const work = generate(protocol, row, controller.signal);
	work.catch(() => undefined);
	await jest.advanceTimersByTimeAsync(0);
	controller.abort(new Error('stopped'));
	const asked = provider.sent.length;

	await expect(settle(work)).rejects.toThrow();
	expect(provider.sent.length - asked).toBeLessThanOrEqual(1);
});

it('signs every request of a key pair with a short token of its own', async () => {
	const row = cases['jwt-task'];
	const provider = new FakeProvider({ [row.submit]: [row.accepted], [row.status]: [row.done], [FILE]: [file('x', 'video/mp4')] });
	await settle(generate('jwt-task', row));

	const token = provider.sent[0].headers.get('authorization')?.slice('Bearer '.length) ?? '';
	const [header, payload, signature] = token.split('.');
	const { iss, exp, nbf } = JSON.parse(Buffer.from(payload, 'base64url').toString());
	expect(iss).toBe('access');
	expect(exp - nbf).toBe(1805);
	expect(signature).toBe(crypto.createHmac('sha256', 'secret').update(`${header}.${payload}`).digest('base64url'));
	expect(token).not.toContain('secret');
	await expect(settle(generate('jwt-task', { ...row, key: 'only-one-part' }))).rejects.toBeInstanceOf(VideoProviderAuthError);
});

it.each(rows)('%s: keeps asking for an ordered video while a check or the download fails for a moment, and orders it once', async (protocol, row) => {
	const pieces = [new Uint8Array([1, 2])];
	const torn = new Response(
		new ReadableStream({
			pull(stream) {
				const piece = pieces.shift();
				if (piece) stream.enqueue(piece);
				else stream.error(new TypeError('terminated'));
			},
		})
	);
	const provider = new FakeProvider({
		[row.submit]: [row.accepted],
		[row.status]: [new Response('busy', { status: 503 }), new TypeError('fetch failed'), new Response('slow down', { status: 429 }), row.done],
		...structuredClone(row.more),
		[FILE]: [new Response('busy', { status: 502 }), ...(protocol === 'task' ? [] : [torn]), file('the video', 'video/webm')],
	});

	await expect(settle(generate(protocol, row))).resolves.toEqual({ base64: base64('the video'), mimeType: 'video/webm' });
	expect(provider.sent.filter(({ url }) => url === row.submit)).toHaveLength(1);
});

it.each(rows)('%s: places an order that failed only once', async (protocol, row) => {
	const provider = new FakeProvider({ [row.submit]: [new Response('busy', { status: 503 }), new TypeError('fetch failed'), row.accepted] });

	await expect(settle(generate(protocol, row))).rejects.toThrow(/503.*busy/);
	expect(provider.sent).toHaveLength(1);
	await expect(settle(generate(protocol, row))).rejects.toThrow('fetch failed');
	expect(provider.sent).toHaveLength(2);
});

it('takes a video that comes with the answer', async () => {
	const provider = new FakeProvider({
		[`${API}/interactions`]: [
			{ steps: [{ type: 'thought', content: [{ type: 'video', data: 'no' }] }, { type: 'model_output', content: [{ type: 'video', data: 'YQ==', mime_type: 'video/mp4' }] }] },
			{ status: 'failed', error: { message: 'Blocked.' } },
			{ steps: [] },
		],
		[`${API}/fast`]: [{ video: { url: FILE } }, {}],
		[FILE]: [file('the video')],
	});
	const media = [{ type: 'image', data: 'YQ==' }];

	await expect(generate('interactions', { options: { media, seed: 1 } })).resolves.toEqual({ base64: 'YQ==', mimeType: 'video/mp4' });
	expect(provider.sent[0].body).toEqual({ seed: 1, model: 'model-1', input: [...media, { type: 'text', text: 'a fox' }] });
	await expect(generate('interactions', {})).rejects.toThrow('Blocked.');
	await expect(generate('interactions', {})).rejects.toThrow('no video');
	await expect(generate('sync', { metadata: { endpoint: 'fast' } })).resolves.toEqual({ base64: base64('the video'), mimeType: 'video/mp4' });
	expect(provider.sent.at(-2)?.headers.get('authorization')).toBe('Key key');
	expect(provider.sent.at(-1)?.headers.has('authorization')).toBe(false);
	await expect(generate('sync', { metadata: { endpoint: 'fast' } })).rejects.toThrow('no video');
});

it('puts the options over the defaults of the model and sends the name the provider knows', async () => {
	const row = cases.videos;
	const provider = new FakeProvider({ [row.submit]: [row.accepted], [row.status]: [row.done], [FILE]: [file('x')] });
	await settle(generate('videos', { metadata: { apiModelId: 'model-1-2026', requestDefaults: { duration: 5, size: 'small' } }, options: { duration: 9 } }));

	expect(provider.sent[0].body).toEqual({ model: 'model-1-2026', prompt: 'a fox', duration: 9, size: 'small' });
});

it('refuses a video that is too large before it downloads it', async () => {
	const row = cases.videos;
	const large = new Response('x', { headers: { 'content-length': String(300 * 1024 * 1024) } });
	new FakeProvider({ [row.submit]: [row.accepted, row.accepted], [row.status]: [row.done, row.done], [FILE]: [large, new Response('gone', { status: 404 })] });

	await expect(settle(generate('videos', row))).rejects.toThrow('size limit');
	await expect(settle(generate('videos', row))).rejects.toThrow('404');
});

it('gives up after ten minutes', async () => {
	const row = cases.videos;
	const provider = new FakeProvider({ [row.submit]: [row.accepted], [row.status]: Array(200).fill(row.pending) });

	await expect(settle(generate('videos', row))).rejects.toThrow('timed out');
	expect(provider.sent).toHaveLength(121);
});

it('refuses a model with a protocol it does not know', async () => {
	await expect(generate('toString', {})).rejects.toBeInstanceOf(VideoProviderUnsupportedError);
});

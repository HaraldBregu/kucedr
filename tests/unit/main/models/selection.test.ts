import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = mkdtempSync(path.join(tmpdir(), 'kucedr-selection-'));
process.env.KUCEDR_E2E_DATA_ROOT = root;
jest.mock('electron-store', () => jest.requireActual('../shared/conf'));

import { getRagConfiguration } from '../../../../src/main/agent/knowledge/rag/rag_store';
import { cacheKey } from '../../../../src/main/models/adapters/llm/key';
import { keepRecentImages } from '../../../../src/main/models/adapters/llm/recent';
import { url } from '../../../../src/main/models/adapters/llm/url';
import { getModelId, getOptions, getProviderId, resolveOptions, setModelId, setOptions, setProviderId, setSelection } from '../../../../src/main/models/selection';

afterAll(() => rmSync(root, { recursive: true, force: true }));

it('keeps each kind of model apart', () => {
	const kinds = ['text', 'image', 'video', 'sound', 'voice', 'realtimeVoice', 'transcribe', 'embedding'] as const;
	for (const kind of kinds) setSelection(kind, `maker-${kind}`, `model-${kind}`);

	for (const kind of kinds) expect([getProviderId(kind), getModelId(kind)]).toEqual([`maker-${kind}`, `model-${kind}`]);
	expect(getRagConfiguration()).toMatchObject({ embeddingProviderId: 'maker-embedding', embeddingModelId: 'model-embedding' });

	setProviderId('image', 'other');
	setModelId('text', ' ');
	expect([getProviderId('image'), getModelId('image'), getModelId('text')]).toEqual(['other', 'model-image', undefined]);
});

it('hands the options of one model to no other', () => {
	setSelection('image', 'maker', 'one');
	setOptions('image', { size: '1024x1024', quality: 'high' });

	expect(resolveOptions('image', 'maker', 'one', { quality: 'low' })).toEqual({ size: '1024x1024', quality: 'low' });
	expect(resolveOptions('image', 'maker', 'two')).toBeUndefined();
	expect(resolveOptions('image', 'other', 'one', { n: 2 })).toEqual({ n: 2 });

	setSelection('image', 'maker', 'one');
	expect(getOptions('image')).toEqual({ size: '1024x1024', quality: 'high' });
	setSelection('image', 'maker', 'two');
	expect(getOptions('image')).toEqual({});
});

it('gives a provider a name for the chat that tells it nothing', () => {
	const chat = 'aaaaaaaa-1111-4111-8111-111111111111';
	const key = cacheKey('OpenAI', chat);

	expect(key).toMatch(/^[0-9a-f]{32}$/);
	expect(cacheKey('openai', chat)).toBe(key);
	expect(cacheKey('mistral', chat)).not.toBe(key);
	expect(cacheKey('openai', 'bbbbbbbb-1111-4111-8111-111111111111')).not.toBe(key);
	const file = path.join(root, 'settings', 'cache_key');
	expect(readFileSync(file)).toHaveLength(32);
	if (process.platform !== 'win32') expect(statSync(file).mode & 0o777).toBe(0o600);
	jest.isolateModules(() => {
		const again = jest.requireActual<typeof import('../../../../src/main/models/adapters/llm/key')>('../../../../src/main/models/adapters/llm/key');
		expect(again.cacheKey('openai', chat)).toBe(key);
	});
});

it('keeps the last three pictures of the tools and every picture of the user', () => {
	const image = (data: string) => ({ type: 'image' as const, data, mimeType: 'image/png' });
	const tool = (id: string, ...content: unknown[]) => ({ role: 'tool', toolCallId: id, content }) as never;
	const user = { role: 'user', content: [image('mine')] } as never;
	const result = keepRecentImages([user, tool('1', image('a'), { type: 'text', text: 'page' }), tool('2', image('b')), tool('3', image('c')), tool('4', image('d'))]) as unknown as { content: { type: string; data?: string; text?: string }[] }[];

	expect(result.map(({ content }) => content.map((block) => block.data ?? block.text))).toEqual([['mine'], [expect.stringContaining('removed'), 'page'], ['b'], ['c'], ['d']]);
});

it('sends no key to an own server over an open connection', () => {
	expect(() => url({ id: 'custom', apiKey: 'key', baseURL: 'http://models.example/v1' } as never, 'mine')).toThrow();
	expect(url({ id: 'custom', apiKey: 'key', baseURL: 'https://models.example/v1' } as never, 'mine')).toBe('https://models.example/v1');
	expect(url({ id: 'custom', apiKey: '', baseURL: 'http://127.0.0.1:1234/v1' } as never, 'mine')).toBe('http://127.0.0.1:1234/v1');
});

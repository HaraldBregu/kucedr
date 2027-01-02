jest.mock('../../../../src/main/coding/version', () => ({ packageVersion: jest.fn() }));
jest.mock('../../../../src/main/coding/harnesses', () => ({
	codingHarnesses: () => [{
		info: { id: 'codex', name: 'Codex', provider: { id: 'openai-codex', name: 'OpenAI Codex' } },
		protocol: 'app-server',
		authentication: 'oauth2',
		credentialKey: 'codex:openai',
		agent: { id: 'codex', entry: 'codex', providers: ['openai', 'azure'] },
	}],
}));
const mockProviders = [
	{ id: 'azure', name: 'Azure', apiKey: 'sk-azure' },
	{ id: 'openai', name: 'OpenAI', apiKey: 'sk-openai' },
	{ id: 'mistral', name: 'Mistral', apiKey: 'sk-mistral' },
	{ id: 'google', name: 'Google', apiKey: '' },
	{ id: 'kucedr', name: 'Kucedr', apiKey: 'account-token' },
];
jest.mock('../../../../src/main/settings_store', () => ({
	listProviders: () => mockProviders,
	getProvider: (id: string) => mockProviders.find((provider) => provider.id === id),
}));
jest.mock('../../../../src/main/models', () => ({ loadProviders: () => [{ id: 'openai' }, { id: 'kucedr', authentication: 'account' }], modelsFor: () => [] }));

import { Coding } from '../../../../src/main/coding/coding';
import type { CodingStore } from '../../../../src/main/coding/store';
import type { CodingProjectStore } from '../../../../src/main/coding/projects';
import type { CodingHarness } from '../../../../src/main/coding/harness/types';
import { CodingIpc } from '../../../../src/main/ipc/coding';
import { CodingChannels } from '../../../../src/shared/ipc_channels_definitions';
import type { CodingAuthEvent, CodingSettings } from '../../../../src/shared/coding_types';

const settings: CodingSettings = {
	runtime: 'codex',
	providerId: 'openai-codex',
	modelId: 'model-a',
	thinkingLevel: 'medium',
	toolMode: 'coding',
};

test('a new login cancels a stale one instead of refusing', async () => {
	const signals: AbortSignal[] = [];
	const coding = new Coding({
		store: { get: () => settings, set: jest.fn() } as unknown as CodingStore,
		projects: {} as unknown as CodingProjectStore,
		credentials: { get: () => undefined, set: jest.fn() },
		harnesses: {
			codex: {
				run: jest.fn(),
				listModels: async () => ({ providers: [] }),
				connect: (signal: AbortSignal) => {
					signals.push(signal);
					if (signals.length === 1)
						return new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
					return Promise.resolve({ configured: true } as never);
				},
			},
		},
	});
	const stale = coding.connect(1, jest.fn());
	await expect(coding.connect(1, jest.fn())).resolves.toEqual({ configured: true });
	expect(signals[0].aborted).toBe(true);
	await expect(stale).rejects.toThrow('aborted');
	expect(coding.cancelLogin(1)).toBe(false);
});

function signIn(connect: CodingHarness['connect'], key = '') {
	const keys: Record<string, string> = key ? { 'codex:openai': key } : {};
	const disconnect = jest.fn();
	const coding = new Coding({
		store: { get: () => settings, set: jest.fn() } as unknown as CodingStore,
		projects: {} as unknown as CodingProjectStore,
		credentials: { get: (id) => keys[id], set: (id, value) => void (keys[id] = value) },
		harnesses: { codex: { run: jest.fn(), listModels: async () => ({ providers: [] }), connect, disconnect } },
	});
	return { coding, keys, disconnect };
}

test('names the providers with a saved key and never a key or the Kucedr account', () => {
	const { coding, keys } = signIn(undefined);
	expect(coding.savedKeys()).toEqual([
		{ id: 'azure', name: 'Azure' },
		{ id: 'openai', name: 'OpenAI' },
		{ id: 'mistral', name: 'Mistral' },
	]);
	expect(() => coding.setApiKey('', 'codex', 'kucedr')).toThrow();
	expect(() => coding.setApiKey('', 'codex', 'google')).toThrow();
	expect(keys).toEqual({});
	coding.setApiKey('', 'codex', 'openai');
	expect(keys).toEqual({ 'codex:openai': 'sk-openai' });
});

test('offers the saved keys the agent can use when it asks for a secret, that of the asked provider first', async () => {
	const answers: string[] = [];
	const { coding, keys } = signIn(async (_signal, _emit, ask) => {
		answers.push(await ask({ type: 'prompt', message: 'Which plan?' }));
		answers.push(await ask({ type: 'prompt', message: 'Key', secret: true, provider: 'openai' }));
		return { configured: true, apiKey: answers[1] } as never;
	});
	const prompts: CodingAuthEvent[] = [];
	const status = coding.connect(1, (event) => {
		prompts.push(event);
		expect(coding.answerLogin(2, 'x')).toBe(false);
		if (prompts.length === 1) coding.answerLogin(1, 'Pro');
		else {
			expect(() => coding.answerLogin(1, '', 'kucedr')).toThrow();
			coding.answerLogin(1, '', 'openai');
		}
	});
	await expect(status).resolves.toEqual({ configured: true });
	expect(answers).toEqual(['Pro', 'sk-openai']);
	expect(prompts).toEqual([
		{ type: 'prompt', message: 'Which plan?' },
		{ type: 'prompt', message: 'Key', secret: true, provider: 'openai', saved: [{ id: 'openai', name: 'OpenAI' }, { id: 'azure', name: 'Azure' }] },
	]);
	expect(keys).toEqual({ 'codex:openai': 'sk-openai' });
	expect(coding.answerLogin(1, 'late')).toBe(false);
});

test('an account sign-in replaces the key, a failed one keeps it, and sign-out of the agent removes it', async () => {
	const { coding, keys, disconnect } = signIn(
		jest
			.fn()
			.mockRejectedValueOnce(new Error('Denied'))
			.mockResolvedValue({ configured: true }),
		'sk-old'
	);
	await expect(coding.connect(1, jest.fn())).rejects.toThrow('Denied');
	expect(keys['codex:openai']).toBe('sk-old');
	await coding.connect(1, jest.fn());
	expect(keys['codex:openai']).toBe('');
	keys['codex:openai'] = 'sk-new';
	await coding.disconnect('codex', 'openai');
	expect(disconnect).toHaveBeenLastCalledWith('openai');
	expect(keys['codex:openai']).toBe('sk-new');
	await coding.disconnect('codex');
	expect(keys['codex:openai']).toBe('');
});

test('sign-out of the agent removes the key also when the agent could not sign out, and says so', async () => {
	const { coding, keys, disconnect } = signIn(undefined, 'sk-old');
	disconnect.mockRejectedValue(new Error('Codex is not installed'));
	await expect(coding.disconnect('codex', 'openai')).rejects.toThrow('not installed');
	expect(keys['codex:openai']).toBe('sk-old');
	await expect(coding.disconnect('codex')).rejects.toThrow('not installed');
	expect(keys['codex:openai']).toBe('');
});

test('tells every window of an agent once it has an account or a key, and not of a sign-in that failed', async () => {
	const { coding, keys } = signIn(jest.fn().mockRejectedValueOnce(new Error('Denied')).mockResolvedValue({ configured: true }));
	const broadcastToWindows = jest.fn();
	new CodingIpc().register({ coding, sessions: {}, windows: {}, appRegistry: {} } as never, { broadcastToWindows } as never);
	await expect(coding.connect(1, jest.fn(), 'codex')).rejects.toThrow('Denied');
	expect(broadcastToWindows).not.toHaveBeenCalled();
	await coding.connect(1, jest.fn(), 'codex');
	coding.setApiKey('sk-new', 'codex');
	expect(keys['codex:openai']).toBe('sk-new');
	expect(broadcastToWindows.mock.calls).toEqual([
		[CodingChannels.accountChanged, 'codex'],
		[CodingChannels.accountChanged, 'codex'],
	]);
});

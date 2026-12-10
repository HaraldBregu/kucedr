jest.mock('../../../../src/main/coding/version', () => ({ packageVersion: jest.fn() }));
jest.mock('../../../../src/main/coding/harnesses', () => ({
	codingHarnesses: () => [{
		info: { id: 'codex', name: 'Codex', provider: { id: 'openai-codex', name: 'OpenAI Codex' } },
		protocol: 'app-server',
		authentication: 'oauth2',
		credentialKey: 'codex:openai',
	}],
}));

import { Coding } from '../../../../src/main/coding/coding';
import type { CodingStore } from '../../../../src/main/coding/store';
import type { CodingProjectStore } from '../../../../src/main/coding/projects';
import type { CodingSettings } from '../../../../src/shared/coding_types';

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

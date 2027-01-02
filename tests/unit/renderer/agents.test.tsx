import { act, renderHook, waitFor } from '@testing-library/react';
import { useAgents } from '../../../src/renderer/src/pages/home/bots/agents';

const signedIn = new Set<string>();
const listening = new Set<(id: string) => void>();
const listModels = jest.fn(async (id: string) => ({ providers: [{ configured: signedIn.has(id), models: [{ id: `${id}-fast`, name: 'Fast' }] }] }));

beforeEach(() => {
	Object.defineProperty(window, 'coding', {
		configurable: true,
		value: {
			listHarnesses: async () => ['claude', 'codex'].map((id) => ({ id, name: id, features: {} })),
			listModels,
			getSettings: async () => ({ modelId: '' }),
			onAccountChanged: (listener: (id: string) => void) => {
				listening.add(listener);
				return () => void listening.delete(listener);
			},
		},
	});
});

it('offers a coding agent as soon as the user has signed in to it, in the open list and in the next one', async () => {
	const { result, unmount } = renderHook(() => useAgents(true, undefined, 0));
	const models = (): Record<string, string[]> => Object.fromEntries(result.current.agents.map((agent) => [agent.id, agent.models.map(({ id }) => id)]));
	await waitFor(() => expect(result.current.loading).toBe(false));
	expect(models()).toEqual({ claude: [], codex: [] });

	signedIn.add('codex');
	await act(async () => listening.forEach((listener) => listener('codex')));
	await waitFor(() => expect(models()).toEqual({ claude: [], codex: ['codex-fast'] }));

	unmount();
	signedIn.add('claude');
	await act(async () => listening.forEach((listener) => listener('claude')));
	listModels.mockClear();
	const next = renderHook(() => useAgents(true, 'codex', 0));
	await waitFor(() => expect(next.result.current.loading).toBe(false));
	expect(listModels.mock.calls.map(([id]) => id).sort()).toEqual(['claude', 'codex']);
	expect(next.result.current.agents.find(({ id }) => id === 'claude')?.models).toHaveLength(1);
});

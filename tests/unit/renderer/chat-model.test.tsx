import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Engine } from '../../../src/renderer/src/bots/Engine';
import { Model } from '../../../src/renderer/src/pages/home/Model';
import { newChat } from '../../../src/renderer/src/pages/home/bots/start';
import type { Bot } from '../../../src/shared/bot';
import { flush } from './flush';

const mockEfforts = (...levels: string[]) => ({ inputs: { reasoning: { properties: { effort: { enum: levels } } } } });
const mockModels: Record<string, object[]> = {
	acme: [{ id: 'small', name: 'Small', metadata: mockEfforts('low', 'high') }, { id: 'large', name: 'Large', metadata: mockEfforts('low', 'medium') }],
	other: [{ id: 'plain', name: 'Plain' }],
};
const mockProviders = ['Acme', 'Other'].map((name) => ({ id: name.toLowerCase(), name, baseUrl: 'https://models.example' }));
jest.mock('../../../src/renderer/src/lib/providers', () => ({
	...jest.requireActual('../../../src/renderer/src/lib/providers'),
	providers: () => mockProviders,
	providerIdsFor: () => ['acme', 'other'],
	providerModels: (id: string) => mockModels[id],
	liveProviderModels: async (_id: string, models: unknown) => models,
}));

const agent = { getProvider: jest.fn(), getModelId: jest.fn(), getSessionModel: jest.fn(), setSessionModel: jest.fn(), setProvider: jest.fn(), setModelId: jest.fn(), setModelOptions: jest.fn(), getContextWindow: jest.fn() };
const app = { getWorkspaceModel: jest.fn(), setWorkspaceModel: jest.fn() };
const update = jest.fn();
const onContext = jest.fn();
let changed = (): void => undefined;
const claude = { id: 'claude', name: 'Claude Code', provider: { id: 'acme', name: 'Acme' } };

async function show(props: Parameters<typeof Model>[0] = { sessionId: 'chat' }) {
	const view = render(<Model onContext={onContext} {...props} />);
	await flush();
	await waitFor(() => expect(trigger()).toBeEnabled());
	return view;
}
const trigger = (name = 'Change model'): HTMLElement => screen.getByRole('button', { name });
const pick = async (name: string, kind?: string, label?: string): Promise<void> => {
	if (!screen.queryByRole('menu')) await userEvent.click(trigger(label));
	if (kind) await userEvent.click(await screen.findByRole('button', { name: kind }));
	await userEvent.click(within(await screen.findByRole('menu')).getByRole('menuitemradio', { name: new RegExp(`^${name}`) }));
	await flush();
};

beforeEach(() => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	localStorage.clear();
	for (const mock of [...Object.values(agent), ...Object.values(app), update, onContext]) mock.mockReset().mockResolvedValue(undefined);
	agent.getProvider.mockResolvedValue({ id: 'acme' });
	agent.getModelId.mockResolvedValue('small');
	agent.setSessionModel.mockResolvedValue(true);
	Object.defineProperty(window, 'provider', { configurable: true, value: { list: async () => [] } });
	Object.defineProperty(window, 'app', { configurable: true, value: { ...app, onModelsChanged: () => () => undefined } });
	Object.defineProperty(window, 'bots', { configurable: true, value: { update } });
	Object.defineProperty(window, 'coding', {
		configurable: true,
		value: {
			listHarnesses: async () => [claude],
			listModels: async () => ({ providers: [{ id: 'acme', name: 'Acme', configured: true, models: [{ id: 'opus', name: 'Opus', thinkingLevels: ['low', 'max'] }, { id: 'haiku', name: 'Haiku', thinkingLevels: ['low'] }] }] }),
			getSettings: async () => ({ modelId: 'opus' }),
			onAccountChanged: () => () => undefined,
		},
	});
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			...agent,
			onSessionsChanged: (listener: () => void) => {
				changed = listener;
				return () => undefined;
			},
		},
	});
});

describe('the model of a chat', () => {
	it('is its own, not the one of the app', async () => {
		agent.getSessionModel.mockResolvedValue({ providerId: 'other', modelId: 'plain' });
		await show();
		expect(trigger()).toHaveTextContent('Plain');
		agent.getSessionModel.mockResolvedValue({ providerId: 'acme', modelId: 'large' });
		await act(async () => changed());
		expect(trigger()).toHaveTextContent('Large');
		expect(onContext).toHaveBeenLastCalledWith(expect.objectContaining({ providerId: 'acme', modelId: 'large' }));
	});

	it('is picked for this chat only', async () => {
		await show();
		expect(trigger()).toHaveTextContent('Small');
		await pick('Large');
		expect(agent.setSessionModel.mock.calls).toEqual([['chat', { providerId: 'acme', modelId: 'large' }]]);
		expect(agent.setModelId).not.toHaveBeenCalled();
		expect(trigger()).toHaveTextContent('Large');
	});

	it('is kept for a chat that has not started, for no other chat', async () => {
		agent.setSessionModel.mockResolvedValue(false);
		const { unmount } = await show();
		await pick('Large');
		unmount();
		const { unmount: leave } = await show();
		expect(trigger()).toHaveTextContent('Large');
		leave();
		await show({ sessionId: 'another' });
		expect(trigger()).toHaveTextContent('Small');
	});

	it('stays as it was when the pick is refused', async () => {
		agent.setSessionModel.mockRejectedValue(new Error('no'));
		await show();
		await pick('Large');
		expect(screen.getByRole('alert')).toHaveTextContent('Model unavailable');
		expect(trigger()).toHaveTextContent('Small');
	});

	it('is the one of the workspace in its settings', async () => {
		app.getWorkspaceModel.mockResolvedValue({ providerId: 'acme', modelId: 'small' });
		await show({ workspace: true });
		await pick('Plain');
		expect(app.setWorkspaceModel.mock.calls).toEqual([[{ providerId: 'other', modelId: 'plain' }]]);
		expect(agent.setSessionModel).not.toHaveBeenCalled();
	});
});

describe('a coding agent in place of the model', () => {
	it('is offered only where the chat can run on one', async () => {
		agent.getSessionModel.mockResolvedValue({ providerId: 'acme', modelId: 'small' });
		await show();
		await userEvent.click(trigger());
		await screen.findByRole('menu');
		expect(screen.queryByRole('button', { name: 'Harness' })).not.toBeInTheDocument();
	});

	it('takes the place of the model, and gives it back', async () => {
		agent.getSessionModel.mockResolvedValue({ providerId: 'acme', modelId: 'small', agents: true });
		await show();
		await pick('Opus', 'Harness');
		expect(agent.setSessionModel).toHaveBeenLastCalledWith('chat', { harness: { id: 'claude', modelId: 'opus' } });
		expect(trigger()).toHaveTextContent('Claude Code · Opus');
		expect(onContext).toHaveBeenLastCalledWith(expect.objectContaining({ harness: { id: 'claude', name: 'Claude Code' } }));
		await pick('Small', 'Model');
		expect(agent.setSessionModel).toHaveBeenLastCalledWith('chat', { providerId: 'acme', modelId: 'small' });
		expect(trigger()).toHaveTextContent('Small');
	});

	it('is still what was picked in a new chat with a bot when the app starts again before the first message', async () => {
		const start = jest.fn().mockResolvedValue(undefined);
		Object.defineProperty(window, 'bots', { configurable: true, value: { start } });
		const kept = (): unknown => JSON.parse(localStorage.getItem('unsent-bot-chats') ?? '{}');
		const id = await newChat({ id: 'ada' }, undefined, 'claude');
		expect(start.mock.calls).toEqual([['ada', id, undefined]]);
		expect(kept()).toEqual({ [id]: { bot: 'ada', harness: { id: 'claude' } } });

		agent.getSessionModel.mockResolvedValue({ harness: { id: 'claude' }, providerId: 'other', modelId: 'plain', agents: true });
		const { unmount } = await show({ sessionId: id });
		await pick('Opus', 'Harness');
		expect(kept()).toEqual({ [id]: { bot: 'ada', harness: { id: 'claude', modelId: 'opus' } } });
		await pick('Large', 'Model');
		expect(kept()).toEqual({ [id]: { bot: 'ada' } });
		unmount();

		agent.getSessionModel.mockResolvedValue({ providerId: 'other', modelId: 'plain', agents: true });
		const again = await show({ sessionId: id });
		expect(trigger()).toHaveTextContent('Large');
		await pick('Opus', 'Harness');
		again.unmount();
		agent.getSessionModel.mockResolvedValue({ providerId: 'other', modelId: 'plain', agents: true });
		await show({ sessionId: id });
		expect(trigger()).toHaveTextContent('Plain');

		await newChat({ id: 'ada' }, 'shell');
		expect(Object.keys(kept() as object)).toEqual([id]);
	});

	it('keeps its modes with another model, and its effort only where that has it', async () => {
		agent.getSessionModel.mockResolvedValue({ providerId: '', modelId: '', agents: true, harness: { id: 'claude', modelId: 'opus', effort: 'max', plan: true, toolMode: 'coding' } });
		await show();
		await pick('Haiku');
		expect(agent.setSessionModel).toHaveBeenLastCalledWith('chat', { harness: { id: 'claude', modelId: 'haiku', plan: true, toolMode: 'coding' } });
		await pick('Default');
		expect(agent.setSessionModel).toHaveBeenLastCalledWith('chat', { harness: { id: 'claude', plan: true, toolMode: 'coding' } });
	});
});

describe('the model of a bot', () => {
	const bot = (more: Partial<Bot> = {}): Bot => ({ id: 'ada', name: 'Ada', tools: ['read'], ...more }) as Bot;
	const open = async (more?: Partial<Bot>, onSaved = jest.fn()): Promise<jest.Mock> => {
		render(<Engine bot={bot(more)} onSaved={onSaved} />);
		await flush();
		await waitFor(() => expect(trigger('Model')).toBeEnabled());
		return onSaved;
	};

	it('is the one of the app until it has its own', async () => {
		await open();
		expect(trigger('Model')).toHaveTextContent('Small');
		expect(update).not.toHaveBeenCalled();
	});

	it.each([
		['high', undefined],
		['low', 'low'],
	] as const)('is saved at once, an effort of %s kept only where the new one has it', async (effort, kept) => {
		update.mockResolvedValue(bot());
		const onSaved = await open({ model: { providerId: 'acme', modelId: 'small' }, effort });
		await pick('Large', undefined, 'Model');
		expect(update.mock.calls).toEqual([['ada', expect.objectContaining({ tools: ['read'], model: { providerId: 'acme', modelId: 'large' }, effort: kept }), { fields: ['model', 'effort', 'voice'] }]]);
		await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1));
	});

	it('tells why it could not be saved', async () => {
		update.mockRejectedValue(new Error('The bot is gone.'));
		const onSaved = await open();
		await pick('Large', undefined, 'Model');
		expect(await screen.findByRole('alert')).toHaveTextContent('The bot is gone.');
		expect(onSaved).not.toHaveBeenCalled();
	});

	it('runs at the effort that is picked', async () => {
		update.mockResolvedValue(bot());
		await open({ model: { providerId: 'acme', modelId: 'small' } });
		await userEvent.click(trigger('Model'));
		fireEvent.change(await screen.findByRole('slider'), { target: { value: '2' } });
		await waitFor(() => expect(update.mock.calls[0][1]).toMatchObject({ model: { providerId: 'acme', modelId: 'small' }, effort: 'high' }));
	});
});

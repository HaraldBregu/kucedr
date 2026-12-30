import { act, fireEvent, render, screen } from '@testing-library/react';
import TaskForm from '../../../src/renderer/src/pages/tasks/Form';

const task = {
	id: 'task-1',
	name: 'Morning mail',
	prompt: 'Sort the mail.',
	toolsAllow: ['read'],
	skills: [],
	mcp: [],
	ceilings: {},
	createdAt: '2026-12-01T08:00:00.000Z',
	updatedAt: '2026-12-01T08:00:00.000Z',
	spend: { month: '2026-12', tokens: 0, costMicros: 0, unknownCalls: 0 },
	running: false,
};
const update = jest.fn();

beforeEach(() => {
	localStorage.clear();
	update.mockReset().mockImplementation(async (id: string, change: object) => ({ ...task, ...change, id }));
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	const none = jest.fn().mockResolvedValue([]);
	Object.assign(window, {
		tasks: { status: jest.fn().mockResolvedValue([task]), update, webhookRead: jest.fn().mockResolvedValue(undefined) },
		bots: { list: none },
		skills: { list: none },
		mcp: { registry: jest.fn().mockResolvedValue({ servers: [] }), catalog: jest.fn().mockResolvedValue({ tools: [] }) },
		coding: { listHarnesses: none, onAccountChanged: () => () => undefined },
		provider: { list: none, getModelProviders: none, listModels: none },
		services: { list: none },
		app: { models: none, vectorDatabases: none, mcps: none, storages: none },
	});
});
afterEach(() => jest.useRealTimers());

it('saves the last change to a task at once when the window closes, and nothing when there is none', async () => {
	render(<TaskForm id="task-1" onShown={jest.fn()} />);
	fireEvent.click(await screen.findByRole('button', { name: 'Task' }));
	const name = await screen.findByDisplayValue('Morning mail');
	jest.useFakeTimers();
	fireEvent(window, new Event('beforeunload'));
	expect(update).not.toHaveBeenCalled();

	fireEvent.change(name, { target: { value: 'Evening mail' } });
	expect(update).not.toHaveBeenCalled();
	await act(async () => void fireEvent(window, new Event('beforeunload')));
	expect(update).toHaveBeenCalledTimes(1);
	expect(update).toHaveBeenCalledWith('task-1', expect.objectContaining({ name: 'Evening mail' }));
});

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import en from '../../../resources/i18n/en/main.json';
import TaskForm from '../../../src/renderer/src/pages/tasks/Form';

const stored = {
	id: 'task-1',
	name: 'Morning mail',
	prompt: 'Sort the mail.',
	cronExpression: '0 9 * * *',
	toolsAllow: [],
	ceilings: { runTokens: 1000, monthMicros: 2_500_000 },
	createdAt: '2026-12-01T08:00:00.000Z',
	updatedAt: '2026-12-01T08:00:00.000Z',
	spend: { month: '2026-12', tokens: 0, costMicros: 0, unknownCalls: 0 },
	running: false,
};

const open = async (task: object): Promise<void> => {
	const none = jest.fn().mockResolvedValue([]);
	Object.assign(window, {
		tasks: { status: jest.fn().mockResolvedValue([task]), webhookRead: jest.fn() },
		bots: { list: none },
		skills: { list: none },
		mcp: { registry: jest.fn().mockResolvedValue({ servers: [] }), catalog: jest.fn().mockResolvedValue({ tools: [] }) },
		coding: {
			listHarnesses: jest.fn().mockResolvedValue([{ id: 'codex', name: 'Codex', features: {} }]),
			listModels: jest.fn().mockResolvedValue({ providers: [] }),
			getSettings: jest.fn().mockResolvedValue({ modelId: '' }),
			onAccountChanged: jest.fn(() => () => undefined),
		},
		provider: { list: none, getModelProviders: none, listModels: none },
		services: { list: none },
		app: { models: none, vectorDatabases: none, mcps: none, storages: none },
	});
	render(<RouterProvider router={createMemoryRouter([{ path: '/', element: <TaskForm id="task-1" version={stored.updatedAt} /> }])} />);
	await userEvent.click(await screen.findByRole('button', { name: 'Ceilings' }));
};

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(() => localStorage.clear());

it('are offered to a task on a model', async () => {
	await open(stored);
	expect(await screen.findByRole('spinbutton', { name: 'Token ceiling per run' })).toHaveValue(1000);
	expect(screen.getByRole('spinbutton', { name: 'Cost ceiling per month (USD)' })).toHaveValue(2.5);
});

it('are not offered to a task on a coding agent, which they would not hold', async () => {
	await open({ ...stored, harness: { id: 'codex' } });
	expect(await screen.findByText(/^Token and cost ceilings are not available on a coding agent/)).toBeVisible();
	expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
});

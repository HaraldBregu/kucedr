import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../../../resources/i18n/en/main.json';
import { hookUrl } from '../../../src/shared/hook';
import { loadCatalog } from '../../../src/renderer/src/lib/providers';
import TaskForm from '../../../src/renderer/src/pages/tasks/Form';
import type { SavedTask } from '../../../src/renderer/src/pages/tasks/settings';

const openai = { id: 'openai', name: 'OpenAI', baseUrl: 'https://openai.example' };
const stored = {
	id: 'task-1',
	name: 'Morning mail',
	prompt: 'Sort the mail.',
	cronExpression: '0 9 * * *',
	toolsAllow: ['read'],
	skills: ['writer'],
	mcp: ['mcp__mail__list'],
	folder: '/data/mail',
	ceilings: { runTokens: 1000, monthMicros: 2_500_000 },
	createdAt: '2026-12-01T08:00:00.000Z',
	updatedAt: '2026-12-01T08:00:00.000Z',
	spend: { month: '2026-12', tokens: 0, costMicros: 0, unknownCalls: 0 },
	running: false,
};
const tasks = { status: jest.fn(), create: jest.fn(), update: jest.fn(), webhookRead: jest.fn() };
const directory = jest.fn();
const onClose = jest.fn();
const onShown = jest.fn();
const newer = '2026-12-02T08:00:00.000Z';
const newest = '2026-12-03T08:00:00.000Z';

const saved = (): Record<string, unknown> => tasks.update.mock.lastCall[1];
const instructions = (): Promise<HTMLElement> => screen.findByRole('textbox', { name: 'What to do' });
const later = (ms: number): void => act(() => void jest.advanceTimersByTime(ms));

async function edit(task: Record<string, unknown> = stored) {
	tasks.status.mockResolvedValue([task]);
	tasks.update.mockImplementation(async (id: string, change: object) => ({ ...task, ...change, id }));
	const form = (latest: Record<string, unknown>) => <TaskForm id="task-1" latest={latest as unknown as SavedTask} onShown={onShown} />;
	const { unmount, rerender } = render(form(task));
	for (const title of ['Task', 'Skills and tools', 'Ceilings']) await userEvent.click(await screen.findByRole('button', { name: title }));
	await instructions();
	jest.useFakeTimers();
	const changed = async (change: Record<string, unknown>, updatedAt = newer): Promise<void> => {
		rerender(form({ ...task, ...change, updatedAt }));
		await act(async () => undefined);
	};
	return { user: userEvent.setup({ advanceTimers: jest.advanceTimersByTime }), unmount, changed };
}

beforeAll(async () => {
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	await i18n.use(initReactI18next).init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
});

beforeEach(async () => {
	localStorage.clear();
	tasks.status.mockReset().mockResolvedValue([]);
	tasks.create.mockReset().mockResolvedValue({ id: 'made' });
	tasks.update.mockReset();
	tasks.webhookRead.mockReset().mockResolvedValue(undefined);
	directory.mockReset();
	onClose.mockReset();
	onShown.mockReset();
	Object.assign(window, {
		tasks,
		bots: { list: jest.fn().mockResolvedValue([]), directory },
		skills: { list: jest.fn().mockResolvedValue([{ id: 'a', name: 'writer', manifest: {} }, { id: 'b', name: 'reviewer', manifest: {} }]) },
		mcp: {
			registry: jest.fn().mockResolvedValue({ servers: [{ id: 'mail', data: { name: 'Mail' } }, { id: 'off', data: { name: 'Off', enabled: false } }] }),
			catalog: jest.fn().mockResolvedValue({ tools: ['list', 'send'] }),
		},
		coding: {
			listHarnesses: jest.fn().mockResolvedValue([{ id: 'codex', name: 'Codex', features: {} }]),
			listModels: jest.fn().mockResolvedValue({ providers: [{ configured: true, models: [{ id: 'fast', name: 'Fast' }] }] }),
			getSettings: jest.fn().mockResolvedValue({ modelId: '' }),
			onAccountChanged: () => () => undefined,
		},
		provider: { list: jest.fn().mockResolvedValue([]), getModelProviders: jest.fn().mockResolvedValue([openai]), listModels: jest.fn().mockResolvedValue([]) },
		services: { list: jest.fn().mockResolvedValue([]) },
		app: {
			models: jest.fn().mockResolvedValue([{ id: 'gpt', name: 'GPT', type: 'llm', provider: openai }]),
			vectorDatabases: jest.fn().mockResolvedValue([]),
			mcps: jest.fn().mockResolvedValue([]),
			storages: jest.fn().mockResolvedValue([]),
		},
	});
	await loadCatalog();
});

afterEach(() => jest.useRealTimers());

describe('a new task', () => {
	it('starts with no tool, skill or start of its own and with the usual ceilings', async () => {
		const user = userEvent.setup();
		render(<TaskForm onClose={onClose} />);
		const save = await screen.findByRole('button', { name: 'Save' });
		await user.type(await instructions(), '   ');
		expect(save).toBeDisabled();
		await user.type(await instructions(), 'Read the news\nand write a summary');
		await user.click(save);
		await waitFor(() => expect(onClose).toHaveBeenCalledWith('made'));
		expect(tasks.create).toHaveBeenCalledWith({
			name: 'Read the news',
			prompt: 'Read the news\nand write a summary',
			toolsAllow: [],
			skills: [],
			mcp: [],
			propose: false,
			ceilings: { runTokens: 200000, monthMicros: 5000000 },
			trigger: [],
		});
	});

	it('takes the start and the tools picked in the form', async () => {
		const user = userEvent.setup();
		render(<TaskForm onClose={onClose} />);
		await user.type(await instructions(), 'Read the mail');
		await user.click(screen.getByRole('button', { name: 'Web request' }));
		await user.click(await screen.findByRole('button', { name: 'MCP tools' }));
		expect(screen.queryByText('Off')).not.toBeInTheDocument();
		await user.click(await screen.findByRole('menuitem', { name: 'list' }));
		await user.keyboard('{Escape}');
		await user.click(screen.getByRole('button', { name: 'Skills' }));
		await user.click(await screen.findByRole('menuitem', { name: 'reviewer' }));
		await user.keyboard('{Escape}');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(tasks.create).toHaveBeenCalled());
		expect(tasks.create.mock.lastCall[0]).toMatchObject({ trigger: [{ kind: 'webhook' }], mcp: ['mcp__mail__list'], skills: ['reviewer'], toolsAllow: [] });
	});

	it('stays open and says why it could not be saved', async () => {
		const user = userEvent.setup();
		tasks.create.mockRejectedValue(new Error('A task runs at most once every 5 minutes.'));
		render(<TaskForm onClose={onClose} />);
		await user.type(await instructions(), 'Read the mail');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		expect(await screen.findByRole('alert')).toHaveTextContent('A task runs at most once every 5 minutes.');
		expect(onClose).not.toHaveBeenCalled();
		expect(await instructions()).toHaveValue('Read the mail');
	});
});

describe('a saved task', () => {
	it('is saved once, 400 ms after the last change, and sends only what was changed', async () => {
		await edit();
		fireEvent.change(await instructions(), { target: { value: 'Sort' } });
		later(399);
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(399);
		expect(tasks.update).not.toHaveBeenCalled();
		later(1);
		expect(tasks.update).toHaveBeenCalledTimes(1);
		expect(tasks.update).toHaveBeenCalledWith('task-1', { prompt: 'Sort the letters.' });
	});

	it('sends the settings of the next change only, once the one before is saved', async () => {
		await edit();
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		await act(async () => undefined);
		fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Letters' } });
		later(400);
		expect(saved()).toEqual({ name: 'Letters' });
	});

	it('shows a setting changed elsewhere, and does not send it back when another one is changed here', async () => {
		const { changed } = await edit();
		await changed({ folder: '/data/letters', ceilings: { runTokens: 7 } });
		expect(screen.getByRole('button', { name: 'letters' })).toBeInTheDocument();
		expect(screen.getByRole('spinbutton', { name: 'Token ceiling per run' })).toHaveValue(7);
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		expect(tasks.update.mock.calls).toEqual([['task-1', { prompt: 'Sort the letters.' }]]);
	});

	it('is saved at once when its page closes before that', async () => {
		const { unmount } = await edit();
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		unmount();
		expect(tasks.update).toHaveBeenCalledTimes(1);
		expect(saved()).toMatchObject({ prompt: 'Sort the letters.' });
	});

	it('keeps what was typed while its save is under way and another version comes in', async () => {
		const { changed } = await edit();
		let answer: (task: object) => void = () => undefined;
		tasks.update.mockReturnValue(new Promise((resolve) => (answer = resolve)));
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		await changed({ prompt: 'Send the mail.' });
		expect(await instructions()).toHaveValue('Sort the letters.');
		await act(async () => answer({ ...stored, prompt: 'Sort the letters.', updatedAt: newest }));
		expect(await instructions()).toHaveValue('Sort the letters.');
	});

	it('is not saved without a text, says that the saved one stays and shows it again once the task is changed elsewhere', async () => {
		const { changed } = await edit();
		fireEvent.change(await instructions(), { target: { value: ' ' } });
		later(400);
		await act(async () => undefined);
		expect(tasks.update).not.toHaveBeenCalled();
		expect(await instructions()).toHaveValue(' ');
		expect(screen.getByRole('alert')).toHaveTextContent(en.settings.cron.form.promptMissing);
		await changed({ prompt: 'Send the mail.' });
		expect(await instructions()).toHaveValue('Send the mail.');
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('saves another setting while it has no text, and lets nothing be approved that is not on screen', async () => {
		await edit();
		fireEvent.change(await instructions(), { target: { value: '' } });
		fireEvent.change(screen.getByRole('spinbutton', { name: 'Token ceiling per run' }), { target: { value: '500' } });
		later(400);
		await act(async () => undefined);
		expect(tasks.update.mock.calls).toEqual([['task-1', { ceilings: { runTokens: 500, monthMicros: 2_500_000 } }]]);
		expect(onShown).toHaveBeenLastCalledWith('');
	});

	it('is not saved again when its page closes after that', async () => {
		const { unmount } = await edit();
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		unmount();
		expect(tasks.update).toHaveBeenCalledTimes(1);
	});

	it('is not saved by opening and closing it', async () => {
		const { unmount } = await edit();
		later(1000);
		unmount();
		expect(tasks.update).not.toHaveBeenCalled();
	});

	it('keeps its instructions when the field is emptied', async () => {
		const { unmount } = await edit();
		fireEvent.change(await instructions(), { target: { value: '  ' } });
		later(400);
		unmount();
		expect(tasks.update).not.toHaveBeenCalled();
	});

	it('loses its start when it is set to run by hand', async () => {
		const { user } = await edit();
		await user.click(screen.getByRole('button', { name: 'Remove trigger: Time' }));
		later(400);
		expect(saved()).toHaveProperty('trigger', []);
	});

	it('goes back to the workspace folder, or to the one picked', async () => {
		const { user } = await edit();
		await user.click(screen.getByRole('button', { name: 'Use the workspace' }));
		later(400);
		expect(saved()).toHaveProperty('folder', null);

		directory.mockResolvedValue('/data/letters');
		await user.click(screen.getByRole('button', { name: 'Workspace' }));
		await act(async () => undefined);
		await act(async () => undefined);
		expect(directory).toHaveBeenCalledTimes(1);
		expect(screen.getByRole('button', { name: 'letters' })).toBeInTheDocument();
		later(400);
		expect(saved()).toHaveProperty('folder', '/data/letters');
	});

	it('has no ceiling when a field is emptied, and takes dollars for the month', async () => {
		await edit();
		fireEvent.change(screen.getByRole('spinbutton', { name: 'Token ceiling per run' }), { target: { value: '' } });
		fireEvent.change(screen.getByRole('spinbutton', { name: 'Cost ceiling per month (USD)' }), { target: { value: '8.2' } });
		later(400);
		expect(saved().ceilings).toEqual({ monthMicros: 8_200_000 });
	});

	it('runs on the picked coding agent in place of its model', async () => {
		const { user } = await edit({ ...stored, model: { providerId: 'openai', modelId: 'gpt' }, effort: 'high' });
		await user.click(screen.getByRole('button', { name: 'Harness' }));
		await user.click(await screen.findByRole('menuitemradio', { name: /Fast/ }));
		later(400);
		expect(saved()).toMatchObject({ harness: { id: 'codex', modelId: 'fast' }, model: null, effort: null });
	});

	it('works on a copy or not as its switch says', async () => {
		const { user } = await edit({ ...stored, propose: true });
		const propose = screen.getByRole('switch', { name: 'Propose changes' });
		expect(propose).toBeChecked();
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		expect(saved()).not.toHaveProperty('propose');
		await user.click(propose);
		later(400);
		expect(saved()).toHaveProperty('propose', false);
	});

	it('tells when a change was refused, keeps what was typed and tries it once more when its page closes', async () => {
		const { unmount } = await edit();
		tasks.update.mockRejectedValue(new Error('The folder is excluded.'));
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		await act(async () => undefined);
		expect(screen.getByRole('alert')).toHaveTextContent('The folder is excluded.');
		expect(await instructions()).toHaveValue('Sort the letters.');
		expect(onShown).toHaveBeenLastCalledWith('');
		unmount();
		expect(tasks.update).toHaveBeenCalledTimes(2);
		expect(saved()).toMatchObject({ prompt: 'Sort the letters.' });
	});

	it('keeps every skill for a task saved before skills could be picked', async () => {
		const { skills: _skills, ...old } = stored;
		await edit({ ...old, toolsAllow: ['read', 'skill'] });
		expect(screen.getByRole('button', { name: 'Skills' })).toHaveTextContent('2 of 2');
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		expect(saved()).not.toHaveProperty('skills');
	});

	it('has no skill when it was saved before skills could be picked and could not load one', async () => {
		const { skills: _skills, ...old } = stored;
		await edit(old);
		expect(screen.getByRole('button', { name: 'Skills' })).toHaveTextContent('None');
	});

	it('offers only the skills it can load, each name once', async () => {
		const list = [{ id: 'a', name: 'writer', manifest: {} }, { id: 'c', name: 'writer', manifest: {} }, { id: 'd', name: 'broken', manifest: {}, diagnostics: [{ level: 'error' }] }];
		(window.skills.list as unknown as jest.Mock).mockResolvedValue(list);
		await edit();
		expect(screen.getByRole('button', { name: 'Skills' })).toHaveTextContent('1 of 1');
	});

	it('keeps the tools of a task saved before tools could be picked when something else changes', async () => {
		const { toolsAllow: _toolsAllow, mcp: _mcp, skills: _skills, ...old } = stored;
		await edit(old);
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		expect(saved()).not.toHaveProperty('mcp');
		expect(saved()).not.toHaveProperty('toolsAllow');
	});

	it('shows such a task with every MCP tool, keeps them when a tool of the app is taken away, and lets them be taken away', async () => {
		const { toolsAllow: _toolsAllow, mcp: _mcp, ...old } = stored;
		const { user } = await edit(old);
		expect(screen.getByRole('button', { name: 'MCP tools' })).toHaveTextContent('2 of 2');
		await user.click(screen.getByRole('button', { name: 'Allowed tools' }));
		await user.click(await screen.findByRole('menuitem', { name: 'Read file' }));
		later(400);
		await waitFor(() => expect(saved()).toMatchObject({ toolsAllow: expect.not.arrayContaining(['read']), mcp: ['mcp__mail__list', 'mcp__mail__send'] }));
		await user.keyboard('{Escape}');
		await user.click(screen.getByRole('button', { name: 'MCP tools' }));
		await user.click(await screen.findByRole('menuitem', { name: 'list' }));
		await user.click(await screen.findByRole('menuitem', { name: 'send' }));
		later(400);
		await waitFor(() => expect(saved()).toMatchObject({ mcp: [] }));
	});

	it('is saved with the tools picked for a task that had all of them when the window closes right after the pick', async () => {
		const { toolsAllow: _toolsAllow, mcp: _mcp, ...old } = stored;
		const { user } = await edit(old);
		await user.click(screen.getByRole('button', { name: 'Allowed tools' }));
		await user.click(await screen.findByRole('menuitem', { name: 'Read file' }));
		fireEvent(window, new Event('beforeunload'));
		expect(tasks.update).toHaveBeenCalledTimes(1);
		expect(saved()).toEqual({ toolsAllow: expect.not.arrayContaining(['read']), mcp: ['mcp__mail__list', 'mcp__mail__send'] });
	});

	it('shows its address and secret as soon as a start by web request is saved', async () => {
		const { user } = await edit();
		tasks.update.mockImplementation(async (id: string, change: object) => ({ ...stored, ...change, cronExpression: undefined, webhook: { token: 'sealed' }, id, updatedAt: newer }));
		tasks.webhookRead.mockRejectedValueOnce(new Error('This task has no address.')).mockResolvedValue({ port: 4180, token: 'secret' });
		await user.click(screen.getByRole('button', { name: 'Web request' }));
		await act(async () => undefined);
		expect(screen.queryByRole('textbox', { name: 'Address' })).not.toBeInTheDocument();
		later(400);
		await act(async () => undefined);
		await act(async () => undefined);
		expect(saved()).toEqual({ trigger: [{ kind: 'schedule', cron: '0 9 * * *' }, { kind: 'webhook' }] });
		expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue(hookUrl(4180, 'task-1'));
		expect(screen.getByLabelText('Secret')).toHaveValue('secret');
	});
});

describe('the version of a task its page shows', () => {
	it.each([
		['tools', { toolsAllow: ['read'] }, 'Allowed tools', '1 of 13'],
		['MCP tools', { mcp: ['mcp__mail__list'] }, 'MCP tools', '1 of 2'],
	])('is the new one only with the fewer %s on screen that a save brought back for a task that had all of them', async (_what, change, name, count) => {
		const { toolsAllow: _toolsAllow, mcp: _mcp, ...old } = stored;
		await edit(old);
		const shown: (string | null)[] = [];
		onShown.mockImplementation((version: string) => version === newer && shown.push(screen.getByRole('button', { name }).textContent));
		tasks.update.mockImplementation(async (id: string, request: object) => ({ ...old, ...change, ...request, id, updatedAt: newer }));
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		later(400);
		await act(async () => undefined);
		expect(shown).toEqual([expect.stringContaining(count)]);
		expect(await instructions()).toHaveValue('Sort the letters.');
	});

	it('is the new one after the assistant changed the task', async () => {
		const { changed } = await edit();
		expect(onShown).toHaveBeenLastCalledWith(stored.updatedAt);
		await changed({ prompt: 'Send everything away.', propose: true });
		expect(await instructions()).toHaveValue('Send everything away.');
		expect(screen.getByRole('switch', { name: 'Propose changes' })).toBeChecked();
		expect(onShown).toHaveBeenLastCalledWith(newer);
	});

	it('is none while the user has an edit that is not saved, which a change of the assistant leaves alone', async () => {
		const { changed } = await edit();
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		expect(onShown).toHaveBeenLastCalledWith('');
		await changed({ prompt: 'Send everything away.' });
		expect(await instructions()).toHaveValue('Sort the letters.');
		expect(onShown).toHaveBeenLastCalledWith('');

		tasks.update.mockImplementation(async (id: string, change: object) => ({ ...stored, ...change, id, updatedAt: newest }));
		later(400);
		await act(async () => undefined);
		expect(await instructions()).toHaveValue('Sort the letters.');
		expect(onShown).toHaveBeenLastCalledWith(newest);
	});

	it.each([
		['folder', { folder: '/data/letters' }, () => screen.getByRole('button', { name: 'letters' })],
		['start', { cronExpression: undefined, webhook: { token: 'sealed' } }, () => screen.getByRole('group', { name: 'Web request' })],
	])('is the new one only with the %s on screen that a save brought back changed elsewhere', async (_what, change, shown) => {
		await edit();
		tasks.update.mockImplementation(async (id: string, request: object) => ({ ...stored, ...change, ...request, id, updatedAt: newer }));
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		expect(shown).toThrow();
		const seen: HTMLElement[] = [];
		onShown.mockImplementation((version: string) => version === newer && seen.push(shown()));
		later(400);
		await act(async () => undefined);
		expect(seen).toEqual([shown()]);
		expect(await instructions()).toHaveValue('Sort the letters.');
	});

	it('is none after a save that brought back another folder while the user typed on, until that is saved and the folder shows', async () => {
		await edit();
		let answer: (task: object) => void = () => undefined;
		tasks.update.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
		fireEvent.change(await instructions(), { target: { value: 'Sort' } });
		later(400);
		fireEvent.change(await instructions(), { target: { value: 'Sort the letters.' } });
		await act(async () => answer({ ...stored, prompt: 'Sort', folder: '/data/letters', updatedAt: newer }));
		expect(screen.queryByRole('button', { name: 'letters' })).not.toBeInTheDocument();
		expect(await instructions()).toHaveValue('Sort the letters.');
		expect(onShown).toHaveBeenLastCalledWith('');

		tasks.update.mockImplementation(async (id: string, request: object) => ({ ...stored, folder: '/data/letters', ...request, id, updatedAt: newest }));
		later(400);
		await act(async () => undefined);
		expect(saved()).toEqual({ prompt: 'Sort the letters.' });
		expect(screen.getByRole('button', { name: 'letters' })).toBeInTheDocument();
		expect(onShown).toHaveBeenLastCalledWith(newest);
	});
});

it('says that a deleted task is gone', async () => {
	render(<TaskForm id="gone" />);
	expect(await screen.findByRole('alert')).toHaveTextContent('The scheduled task may have been removed.');
	expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
});

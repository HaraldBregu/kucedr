import type { ComponentProps } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BotEdit } from '../../../src/renderer/src/pages/home/bots/Edit';
import { BOT_TOOL_GROUPS } from '../../../src/renderer/src/pages/home/bots/tools';
import { loadCatalog } from '../../../src/renderer/src/lib/providers';
import { mergeTasks } from '../../../src/shared/bot_tasks';
import { BOT_ALWAYS_TOOLS, BOT_DEFAULT_TOOLS, BOT_TOOL_IDS } from '../../../src/shared/bot_tools';
import type { Bot, BotTask } from '../../../src/shared/bot';

jest.mock('../../../src/renderer/src/components/app/bots/images', () => ({ IMAGES: { fox: 'fox.png', owl: 'owl.png' } }));

const bots = {
	list: jest.fn(),
	all: jest.fn(),
	update: jest.fn(),
	create: jest.fn(),
	run: jest.fn(),
	pause: jest.fn(),
	directory: jest.fn(),
	hook: jest.fn(),
	openMemory: jest.fn(),
};
const showContextMenu = jest.fn();
const createImage = jest.fn();
let changed = (): void => undefined;

const task = (id: string, text: string, more: Partial<BotTask> = {}): BotTask => ({ id, text, ...more }) as BotTask;
const bot = (more: Partial<Bot> = {}): Bot =>
	({
		id: 'adam',
		name: 'Adam',
		detail: 'Developer',
		description: 'Writes code.',
		avatar: { from: '#000000', to: '#ffffff', angle: 0, shadow: 'none', image: 'fox' },
		model: { providerId: 'acme', modelId: 'one' },
		tools: ['read'],
		skills: [],
		createdAt: '2026-01-01T00:00:00.000Z',
		...more,
	}) as Bot;
const acme = { id: 'acme', name: 'Acme', baseUrl: 'https://acme.example', authentication: 'none' };
const model = (id: string, kind: string) => ({ id, name: id, type: kind, provider: acme });
const fails = { at: '2026-01-01T00:00:00.000Z', session: 's', trigger: 'schedule' as const, durationMs: 1, error: 'No key' };

const settle = (ms = 0): Promise<void> => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const user = userEvent.setup({ advanceTimers: (ms) => jest.advanceTimersByTime(ms) });
type Props = Partial<ComponentProps<typeof BotEdit>>;
const view = (props: Props) => <BotEdit open onSaved={jest.fn()} {...props} />;
async function show(props: Props) {
	const result = render(view(props));
	await settle();
	return { ...result, update: async (next: Props) => (result.rerender(view(next)), settle()) };
}
const field = (name: string): HTMLInputElement => screen.getByLabelText(name);
const type = (name: string, value: string): boolean => fireEvent.change(field(name), { target: { value } });
const page = async (name: string): Promise<void> => void (await user.click(screen.getByRole('button', { name })));
const pickFromMenu = async (element: HTMLElement, action: string): Promise<void> => {
	showContextMenu.mockResolvedValueOnce(action);
	fireEvent.contextMenu(element);
	await settle();
};
const confirm = async (name: string): Promise<void> => {
	await user.click(within(screen.getByRole('dialog')).getByRole('button', { name }));
	await settle();
};
const saved = (call = 0): { id: string; input: Bot; fields: string[]; tasks: string[] } => {
	const [id, input, change] = bots.update.mock.calls[call];
	return { id, input, fields: change.fields, tasks: change.tasks };
};

beforeEach(async () => {
	jest.useFakeTimers();
	Object.defineProperty(window, 'PointerEvent', { configurable: true, value: MouseEvent });
	localStorage.clear();
	for (const mock of Object.values(bots)) mock.mockReset().mockResolvedValue(undefined);
	bots.list.mockResolvedValue([]);
	bots.all.mockResolvedValue([]);
	bots.update.mockImplementation(async (id: string, input: Partial<Bot>) => bot({ ...input, id }));
	bots.create.mockImplementation(async (input: Partial<Bot>) => bot({ ...input, id: 'made' }));
	showContextMenu.mockReset().mockResolvedValue(undefined);
	createImage.mockReset();
	Object.defineProperty(window, 'bots', { configurable: true, value: bots });
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu } });
	Object.defineProperty(window, 'skills', {
		configurable: true,
		value: { list: jest.fn().mockResolvedValue([{ name: 'tidy', description: 'Tidies', manifest: {} }, { name: 'write', description: 'Writes', manifest: {} }]) },
	});
	Object.defineProperty(window, 'provider', { configurable: true, value: { list: jest.fn().mockResolvedValue([]), getModelProviders: async () => [acme] } });
	Object.defineProperty(window, 'services', { configurable: true, value: { list: async () => [] } });
	Object.defineProperty(window, 'mcp', {
		configurable: true,
		value: {
			registry: jest.fn().mockResolvedValue({
				servers: [
					{ id: 'files', data: { name: 'Files server', enabled: true } },
					{ id: 'off', data: { name: 'Off server', enabled: false } },
				],
			}),
			catalog: jest.fn(async (id: string) => ({ tools: [`${id}_read`] })),
		},
	});
	Object.defineProperty(window, 'coding', {
		configurable: true,
		value: { listHarnesses: jest.fn().mockResolvedValue([]), listModels: jest.fn(), getSettings: jest.fn(), onAccountChanged: () => () => undefined },
	});
	Object.defineProperty(window, 'app', { configurable: true, value: { getWorkspaceImageModel: jest.fn().mockResolvedValue({}), onModelsChanged: () => () => undefined, models: async () => [model('one', 'llm'), model('two', 'llm'), model('ear', 'speech-to-text')], vectorDatabases: async () => [], mcps: async () => [], storages: async () => [] } });
	Object.defineProperty(window, 'models', { configurable: true, value: { image: { createImage } } });
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			getProvider: jest.fn().mockResolvedValue({ id: 'app' }),
			getModelId: jest.fn().mockResolvedValue('app-model'),
			onSessionsChanged: (listener: () => void) => {
				changed = listener;
				return () => undefined;
			},
		},
	});
	await loadCatalog();
});

afterEach(() => jest.useRealTimers());

describe('a bot in the sidebar', () => {
	it('is saved once, a moment after the last change, with only what was changed', async () => {
		const onSaved = jest.fn();
		await show({ bot: bot(), inline: true, page: 'about', onSaved });
		type('Name', 'Adam S');
		await settle(300);
		type('Name', 'Adam Smith');
		type('Detail', '  Economist ');
		await settle(399);
		expect(bots.update).not.toHaveBeenCalled();
		await settle(1);
		expect(bots.update).toHaveBeenCalledTimes(1);
		expect(saved()).toMatchObject({ id: 'adam', input: { name: 'Adam Smith', detail: 'Economist' }, tasks: [] });
		expect([...saved().fields].sort()).toEqual(['detail', 'name']);
		expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ name: 'Adam Smith' }), false);
		await settle(2000);
		expect(bots.update).toHaveBeenCalledTimes(1);
	});

	it('saves a change made just before the form goes or the window closes', async () => {
		const { unmount } = await show({ bot: bot(), inline: true, page: 'about' });
		type('Detail', 'Economist');
		fireEvent(window, new Event('beforeunload'));
		expect(bots.update).toHaveBeenCalledTimes(1);
		expect(saved().input.detail).toBe('Economist');
		await settle(1000);
		expect(bots.update).toHaveBeenCalledTimes(1);

		type('Detail', 'Historian');
		unmount();
		expect(bots.update).toHaveBeenCalledTimes(2);
		expect(saved(1).input.detail).toBe('Historian');
	});

	it('saves nothing for a bot that was only looked at', async () => {
		const { unmount } = await show({ bot: bot(), inline: true, page: 'about' });
		await settle(1000);
		unmount();
		expect(bots.update).not.toHaveBeenCalled();
	});

	it('gives a change that still waits to its own bot when another one opens', async () => {
		const { rerender } = render(<BotEdit key="adam" open inline page="about" bot={bot()} onSaved={jest.fn()} />);
		await settle();
		type('Detail', 'Economist');
		rerender(<BotEdit key="eve" open inline page="about" bot={bot({ id: 'eve', name: 'Eve', detail: 'Artist' })} onSaved={jest.fn()} />);
		await settle(1000);
		expect(bots.update).toHaveBeenCalledTimes(1);
		expect(saved()).toMatchObject({ id: 'adam', input: { name: 'Adam', detail: 'Economist' } });
		expect(field('Detail')).toHaveValue('Artist');
	});

	it('keeps its name until a new one is typed, and saves the rest meanwhile', async () => {
		await show({ bot: bot(), inline: true, page: 'about' });
		type('Name', '   ');
		type('Detail', 'Economist');
		await settle(400);
		expect(screen.getByRole('alert')).toHaveTextContent('Until you type one, it stays Adam.');
		expect(saved().fields).toEqual(['detail']);

		type('Name', 'Eve');
		await settle(400);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(saved(1)).toMatchObject({ input: { name: 'Eve' }, fields: ['name'] });
	});

	it('says why a change could not be saved and saves it with the next one', async () => {
		bots.update.mockRejectedValueOnce(new Error('The disk is full.'));
		await show({ bot: bot(), inline: true, page: 'about' });
		type('Detail', 'Economist');
		await settle(400);
		expect(screen.getByRole('alert')).toHaveTextContent('The disk is full.');
		type('What it does', 'Counts.');
		await settle(400);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
		expect(saved(1).input).toMatchObject({ detail: 'Economist', description: 'Counts.' });
		expect([...saved(1).fields].sort()).toEqual(['description', 'detail']);
	});

	it('takes over what changed elsewhere, but not over what the user is typing', async () => {
		const { update } = await show({ bot: bot(), inline: true, page: 'about' });
		type('Detail', 'Economist');
		await update({ bot: bot({ detail: 'Changed by the assistant', description: 'New words.' }), inline: true, page: 'about' });
		expect(field('Detail')).toHaveValue('Economist');
		expect(field('What it does')).toHaveValue('New words.');
		await settle(400);
		expect(saved()).toMatchObject({ input: { detail: 'Economist' }, fields: ['detail'] });
	});

	it('is switched off and on again on its own', async () => {
		await show({ bot: bot(), inline: true });
		await user.click(screen.getByRole('switch', { name: 'Enabled' }));
		await settle(400);
		expect(saved()).toMatchObject({ input: { disabled: true }, fields: ['disabled'] });
		await user.click(screen.getByRole('switch', { name: 'Enabled' }));
		await settle(400);
		expect(saved(1).input).not.toHaveProperty('disabled');
		expect(saved(1).fields).toEqual(['disabled']);
	});

	it('gets the tools a picked one needs, and is no longer asked about one it lost', async () => {
		await show({ bot: bot({ tools: ['read', 'bash', 'process_poll'], toolsAsk: ['bash', 'read'] }), inline: true });
		const open = async (name: string): Promise<void> => void (await user.click(screen.getByRole('button', { name })));
		const item = (name: string): HTMLElement => screen.getByRole('menuitem', { name });
		await open('Tools');
		await user.click(item('Click page element'));
		await user.click(item('Execute command'));
		await settle(400);
		expect(saved().input.tools).toEqual(['read', 'process_poll', ...BOT_ALWAYS_TOOLS, 'web_browser_click', 'web_browser_snapshot']);
		expect(saved().input.toolsAsk).toEqual(['read']);
		expect([...saved().fields].sort()).toEqual(['tools', 'toolsAsk']);
		await user.keyboard('{Escape}');
		await open('Ask first');
		expect(screen.queryByRole('menuitem', { name: 'Execute command' })).not.toBeInTheDocument();
		expect(item('Click page element')).toBeInTheDocument();
	});

	it('is offered every tool a bot can have once, and none it cannot have', async () => {
		expect(BOT_TOOL_GROUPS.flatMap((group) => group.tools.map(([, id]) => id)).sort()).toEqual([...BOT_TOOL_IDS].sort());
	});

	it('is offered the tools of the MCP servers that are on, and has none until one is picked', async () => {
		await show({ bot: bot(), inline: true });
		const picker = screen.getByRole('button', { name: 'MCP tools' });
		expect(picker).toHaveTextContent('None');
		await user.click(picker);
		expect(screen.queryByText('off_read')).not.toBeInTheDocument();
		await user.click(screen.getByRole('menuitem', { name: 'files_read' }));
		await settle(400);
		expect(saved()).toMatchObject({ input: { mcp: ['mcp__files__files_read'] }, fields: ['mcp'] });
	});

	it('works in a folder until that is taken back, and in the same one when the choice is cancelled', async () => {
		await show({ bot: bot(), inline: true });
		await user.click(screen.getByRole('button', { name: 'Workspace' }));
		await settle(400);
		expect(bots.update).not.toHaveBeenCalled();
		bots.directory.mockResolvedValue('/work/site');
		await user.click(screen.getByRole('button', { name: 'Workspace' }));
		await settle();
		await settle(400);
		expect(saved()).toMatchObject({ input: { folder: '/work/site' }, fields: ['folder'] });
		await user.click(screen.getByRole('button', { name: 'Use the workspace' }));
		await settle(400);
		expect(saved(1).input).not.toHaveProperty('folder');
		expect(saved(1).fields).toEqual(['folder']);
	});

	it('does not take the app model for one of its own while it has none', async () => {
		await show({ bot: bot({ model: undefined }), inline: true, page: 'about' });
		type('Detail', 'Economist');
		await settle(400);
		expect(saved().input).not.toHaveProperty('model');
	});

	it('is saved with the skills that are left, once one of all is taken away', async () => {
		await show({ bot: bot({ skills: undefined }), inline: true });
		await user.click(screen.getByRole('button', { name: 'Skills' }));
		await user.click(screen.getByRole('menuitem', { name: 'tidy' }));
		await settle(400);
		expect(saved()).toMatchObject({ input: { skills: ['write'] }, fields: ['skills'] });
	});

	it('keeps what its settings do not show', async () => {
		await show({ bot: bot({ online: true, tools: ['read', 'bash'], toolsAsk: ['bash', 'mail_send'] }), inline: true, page: 'about' });
		type('Detail', 'Economist');
		await settle(400);
		expect(saved().input).toMatchObject({ online: true, toolsAsk: ['bash', 'mail_send'] });
	});

	it('is saved with the models picked, the effort and the voice of the one before with it', async () => {
		await show({ bot: bot({ effort: 'high' }), inline: true });
		await user.click(screen.getByRole('button', { name: 'Model' }));
		await user.click(screen.getByRole('menuitemradio', { name: /two/ }));
		await settle(400);
		expect(saved().input.model).toEqual({ providerId: 'acme', modelId: 'two' });
		expect([...saved().fields].sort()).toEqual(['effort', 'model', 'voice']);
		await user.keyboard('{Escape}');
		await user.click(screen.getByRole('button', { name: 'Transcription model' }));
		await user.click(screen.getByRole('menuitemradio', { name: /ear/ }));
		await settle(400);
		expect(saved(1)).toMatchObject({ input: { transcription: { providerId: 'acme', modelId: 'ear' } }, fields: ['transcription'] });
	});

	it('gets a picture that was still being drawn when the user went away', async () => {
		let drawn = (_result: { path: string }): void => undefined;
		createImage.mockReturnValue(new Promise((resolve) => (drawn = resolve)));
		const { unmount } = await show({ bot: bot(), inline: true, page: 'about' });
		await page('Edit avatar');
		await user.click(screen.getByRole('button', { name: 'Generate' }));
		await settle();
		unmount();
		expect(bots.update).not.toHaveBeenCalled();
		drawn({ path: 'pictures/adam.png' });
		await settle();
		expect(saved()).toMatchObject({ id: 'adam', input: { name: 'Adam', avatar: { file: 'pictures/adam.png' } }, fields: ['avatar'] });
	});

	it('is saved with its other settings when some of them are refused, which go again with the next change', async () => {
		const onSaved = jest.fn();
		const refused = new Set(['description']);
		bots.update.mockImplementation(async (id: string, input: Partial<Bot>, { fields }: { fields: string[] }) => {
			if (fields.some((name) => refused.has(name))) throw new Error('The description is too long.');
			return bot({ ...input, id });
		});
		await show({ bot: bot(), inline: true, page: 'about', onSaved });
		type('What it does', 'Counts.');
		type('Detail', 'Economist');
		await page('Done');
		await user.click(screen.getByRole('switch', { name: 'Enabled' }));
		await settle(400);
		expect(bots.update.mock.calls.slice(1).map(([, , { fields }]) => fields).sort()).toEqual([['description'], ['detail'], ['disabled']]);
		expect(onSaved).toHaveBeenCalledTimes(1);
		expect(screen.getByRole('alert')).toHaveTextContent('The description is too long.');

		refused.clear();
		bots.update.mockClear();
		await user.click(screen.getByRole('switch', { name: 'Enabled' }));
		await settle(400);
		expect(bots.update).toHaveBeenCalledTimes(1);
		expect([...saved().fields].sort()).toEqual(['description', 'disabled']);
		expect(screen.queryByRole('alert')).not.toBeInTheDocument();
	});

	it('is saved with the model, the effort and the voice in one piece when something else is refused', async () => {
		bots.update.mockImplementation(async (id: string, input: Partial<Bot>, { fields }: { fields: string[] }) => {
			if (fields.includes('disabled')) throw new Error('The bot is at work.');
			return bot({ ...input, id });
		});
		await show({ bot: bot({ effort: 'high' }), inline: true });
		await user.click(screen.getByRole('switch', { name: 'Enabled' }));
		await user.click(screen.getByRole('button', { name: 'Model' }));
		await user.click(screen.getByRole('menuitemradio', { name: /two/ }));
		await settle(400);
		expect(bots.update.mock.calls.slice(1).map(([, , { fields }]) => [...fields].sort())).toEqual([['effort', 'model', 'voice'], ['disabled']]);
	});

	it('tells the page why the change made just before the form closed was refused, and nothing while it is open', async () => {
		const onRefused = jest.fn();
		bots.update.mockRejectedValue(new Error('The disk is full.'));
		const { unmount } = await show({ bot: bot(), inline: true, page: 'about', onRefused });
		type('Detail', 'Economist');
		await settle(400);
		expect(screen.getByRole('alert')).toHaveTextContent('The disk is full.');
		expect(onRefused).not.toHaveBeenCalled();
		type('Detail', 'Historian');
		unmount();
		await settle();
		expect(onRefused.mock.calls).toEqual([['Adam: The disk is full.']]);
	});
});

describe('the background tasks of a bot', () => {
	const news = task('news', 'Read the news', { trigger: { kind: 'schedule', cron: '0 9 * * *' } });
	const inbox = task('inbox', 'File the inbox');
	const row = (text: string): HTMLElement => screen.getByText(text).closest<HTMLElement>('[data-slot="bot-row"]') ?? screen.getByText(text);

	it('are added one at a time, each only once it says what to do', async () => {
		await show({ bot: bot({ tasks: [news] }), inline: true });
		await user.click(screen.getAllByRole('button', { name: 'Add a background task' })[0]);
		expect(screen.getByRole('button', { name: 'Add task' })).toBeDisabled();
		type('What to do', 'Water the plants');
		await settle(1000);
		expect(bots.update).not.toHaveBeenCalled();
		await page('Add task');
		await settle(400);
		const added = saved().input.tasks![1];
		expect(saved().input.tasks).toEqual([news, { id: expect.any(String), text: 'Water the plants' }]);
		expect(saved().fields).toEqual([]);
		expect(saved().tasks).toEqual([added.id]);
	});

	it('are dropped when the user leaves before adding them', async () => {
		await show({ bot: bot(), inline: true });
		await page('Add a background task');
		type('What to do', 'Water the plants');
		await page('Cancel');
		await settle(1000);
		expect(bots.update).not.toHaveBeenCalled();
	});

	it('are saved one by one, so a run or another change of the others is not undone', async () => {
		const { update } = await show({ bot: bot({ tasks: [news, inbox] }), inline: true, page: { task: 'inbox' } });
		type('What to do', 'File the inbox by sender');
		const other = task('news', 'Read the news in Italian', { trigger: { kind: 'schedule', cron: '0 7 * * *' } });
		await update({ bot: bot({ tasks: [other, inbox] }), inline: true, page: { task: 'inbox' } });
		await settle(400);
		expect(saved().tasks).toEqual(['inbox']);
		expect(mergeTasks([other, inbox], saved().input.tasks!, saved().tasks)).toEqual([other, { id: 'inbox', text: 'File the inbox by sender' }]);
	});

	it('are sent again with the next change when they could not be saved', async () => {
		bots.update.mockRejectedValueOnce(new Error('The disk is full.'));
		await show({ bot: bot({ tasks: [news, inbox] }), inline: true });
		await pickFromMenu(row('Read the news'), 'remove');
		await confirm('Remove');
		await settle(400);
		await user.click(screen.getByRole('switch', { name: 'Enabled' }));
		await settle(400);
		expect(saved(1)).toMatchObject({ fields: ['disabled'], tasks: ['news'] });
	});

	it('can wait for those of the other bots of its workspace, not for its own or those of another workspace', async () => {
		const waits = async (...found: Bot[]): Promise<HTMLElement> => {
			bots.all.mockResolvedValue(found.map((item) => ({ bot: item, chats: [] })));
			const { unmount } = await show({ bot: bot({ tasks: [inbox], workspace: 'work' }), workspace: { id: 'work', folder: '/work' }, inline: true, page: { task: 'inbox' } });
			const button = screen.getByRole('button', { name: 'Another task' });
			unmount();
			return button;
		};
		const adam = bot({ tasks: [inbox], workspace: 'work' });
		expect(await waits(adam, bot({ id: 'eve', tasks: [news] }))).toBeDisabled();
		expect(await waits(adam, bot({ id: 'eve', tasks: [news], workspace: 'work' }))).toBeEnabled();
	});

	it('show the address of a web request once the task is saved', async () => {
		await show({ bot: bot({ tasks: [inbox] }), inline: true, page: { task: 'inbox' } });
		bots.update.mockImplementation(async (id: string, input: Bot) => bot({ ...input, id, tasks: input.tasks!.map((item) => ({ ...item, hook: 'sealed' })) }));
		await user.click(screen.getByRole('button', { name: 'Web request' }));
		await settle();
		expect(screen.queryByRole('textbox', { name: 'Address' })).not.toBeInTheDocument();
		bots.hook.mockResolvedValue({ port: 4100, token: 'secret' });
		await settle(400);
		expect(field('Address')).toHaveValue('http://127.0.0.1:4100/hook/inbox');
	});

	it.each([
		[undefined, 'Pause task', true],
		[true, 'Resume task', false],
	])('are paused and resumed alone', async (paused, label, next) => {
		await show({ bot: bot({ tasks: [{ ...news, paused }, inbox] }), inline: true });
		await pickFromMenu(row('Read the news'), 'pause');
		expect(showContextMenu.mock.calls[0][0]).toEqual(expect.arrayContaining([{ id: 'pause', label }]));
		expect(bots.pause).toHaveBeenCalledTimes(1);
		expect(bots.pause).toHaveBeenCalledWith('adam', next, { task: 'news' });
		expect(bots.update).not.toHaveBeenCalled();
	});

	it('have no pause when only the user starts them', async () => {
		await show({ bot: bot({ tasks: [inbox] }), inline: true });
		await pickFromMenu(row('File the inbox'), '');
		expect(showContextMenu.mock.calls[0][0].map((item: { id?: string }) => item.id)).not.toContain('pause');
	});

	it('say when they could not be paused', async () => {
		bots.pause.mockRejectedValue(new Error('The task was not found.'));
		await show({ bot: bot({ tasks: [news] }), inline: true });
		await pickFromMenu(row('Read the news'), 'pause');
		expect(screen.getByRole('alert')).toHaveTextContent('The task was not found.');
	});

	it('are removed only once the user confirms', async () => {
		await show({ bot: bot({ tasks: [news, inbox] }), inline: true });
		await pickFromMenu(row('Read the news'), 'remove');
		await confirm('Cancel');
		await settle(1000);
		expect(bots.update).not.toHaveBeenCalled();
		await pickFromMenu(row('Read the news'), 'remove');
		await confirm('Remove');
		await settle(400);
		expect(saved()).toMatchObject({ input: { tasks: [inbox] }, tasks: ['news'] });
	});

	it('run once at a time from their page, until that run is recorded', async () => {
		await show({ bot: bot({ tasks: [inbox] }), inline: true, page: { task: 'inbox' } });
		await page('Run now');
		await confirm('Cancel');
		expect(bots.run).not.toHaveBeenCalled();
		await page('Run now');
		await confirm('Run');
		expect(bots.run).toHaveBeenCalledWith('adam', 'inbox');
		await user.click(screen.getByText('Run now'));
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

		bots.list.mockResolvedValue([bot({ runs: [{ ...fails, task: 'inbox', at: new Date(Date.now() - 60_000).toISOString() }] })]);
		await act(async () => changed());
		expect(screen.getByLabelText('Running')).toBeInTheDocument();
		bots.list.mockResolvedValue([bot({ runs: [{ ...fails, task: 'inbox', at: new Date(Date.now() + 1000).toISOString() }] })]);
		await act(async () => changed());
		expect(screen.queryByLabelText('Running')).not.toBeInTheDocument();
	});

	it('say why they could not be run', async () => {
		bots.run.mockRejectedValue(new Error('The bot is switched off.'));
		await show({ bot: bot({ tasks: [inbox] }), inline: true, page: { task: 'inbox' } });
		await page('Run now');
		await confirm('Run');
		expect(screen.getByRole('alert')).toHaveTextContent('The bot is switched off.');
		expect(screen.queryByLabelText('Running')).not.toBeInTheDocument();
	});

	it('are run or removed all at once from the menu of the list', async () => {
		await show({ bot: bot({ tasks: [news, inbox] }), inline: true });
		await pickFromMenu(screen.getByText('Background tasks'), 'run-all');
		expect(bots.run).not.toHaveBeenCalled();
		await confirm('Run');
		expect(bots.run.mock.calls).toEqual([['adam', 'news'], ['adam', 'inbox']]);
		await pickFromMenu(screen.getByText('Background tasks'), 'delete-all');
		await confirm('Remove');
		await settle(400);
		expect(saved()).toMatchObject({ input: { tasks: [] }, tasks: ['news', 'inbox'] });
	});

	it('leave the other settings to be saved while one of them is refused', async () => {
		const onSaved = jest.fn();
		bots.update.mockImplementation(async (id: string, input: Partial<Bot>, { tasks }: { tasks: string[] }) => {
			if (tasks?.length) throw new Error('A web page start needs an address.');
			return bot({ ...input, id });
		});
		await show({ bot: bot({ tasks: [news] }), inline: true, page: { task: 'news' }, onSaved });
		await user.click(screen.getByRole('button', { name: 'Web page' }));
		await page('Adam');
		await user.click(screen.getByRole('switch', { name: 'Enabled' }));
		await settle(400);
		expect(bots.update.mock.calls.slice(1).map(([, , change]) => change)).toEqual([{ fields: ['disabled'] }, { fields: [], tasks: ['news'] }]);
		expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ disabled: true }), false);
		expect(screen.getByRole('alert')).toHaveTextContent('A web page start needs an address.');
	});

	it('are started by hand once the one they waited for is removed', async () => {
		const brief = task('brief', 'Write the brief', { trigger: { kind: 'task', task: 'news', on: 'end' } });
		const other = task('other', 'Send the mail', { trigger: { kind: 'task', task: 'inbox', on: 'end' } });
		await show({ bot: bot({ tasks: [news, inbox, brief, other] }), inline: true });
		await pickFromMenu(row('Read the news'), 'remove');
		await confirm('Remove');
		await settle(400);
		expect(saved().input.tasks).toEqual([inbox, { id: 'brief', text: 'Write the brief' }, other]);
		await user.click(screen.getByText('Write the brief'));
		expect(screen.getByText('It runs only when you or the assistant start it.')).toBeInTheDocument();
	});

	it('are no longer paused once started by hand, also when they get a schedule again', async () => {
		bots.update.mockImplementation(async (id: string, input: Bot) =>
			bot({ ...input, id, tasks: input.tasks!.map(({ paused, ...item }) => ({ ...item, ...(paused && item.trigger ? { paused } : {}) })) })
		);
		await show({ bot: bot({ tasks: [{ ...news, paused: true }] }), inline: true, page: { task: 'news' } });
		await user.click(screen.getByRole('button', { name: 'Remove trigger: Time' }));
		await settle(400);
		await user.click(screen.getByRole('button', { name: 'Time' }));
		await settle(400);
		expect(saved(1).input.tasks).toEqual([news]);
		await page('Adam');
		await pickFromMenu(row('Read the news'), '');
		expect(showContextMenu.mock.calls[0][0]).toContainEqual({ id: 'pause', label: 'Pause task' });
	});

	it('tell when three failed runs in a row stopped one', async () => {
		const runs = [1, 2, 3].map(() => ({ ...fails, task: 'news' }));
		const { update } = await show({ bot: bot({ tasks: [news] }), runs: runs.slice(1), inline: true });
		expect(screen.queryByText(/failed runs in a row/)).not.toBeInTheDocument();
		await update({ bot: bot({ tasks: [news] }), runs, inline: true });
		expect(screen.getByText(/3 failed runs in a row/)).toBeInTheDocument();
	});
});

describe('the bot dialog', () => {
	it('makes a bot with the usual tools, in the workspace it was opened for', async () => {
		const onSaved = jest.fn();
		await show({ workspace: { id: 'work', folder: '/work' }, onSaved });
		expect(screen.getByRole('button', { name: 'Create' })).toBeDisabled();
		type('Name', ' Eve ');
		await settle(1000);
		expect(bots.create).not.toHaveBeenCalled();
		await page('Create');
		await settle();
		expect(bots.create).toHaveBeenCalledTimes(1);
		const [input, space] = bots.create.mock.calls[0];
		expect(space).toBe('work');
		expect(input).toMatchObject({ name: 'Eve', tasks: [], mcp: [], skills: [], toolsAsk: [], model: { providerId: 'app', modelId: 'app-model' } });
		expect([...input.tools].sort()).toEqual([...BOT_DEFAULT_TOOLS].sort());
		expect(['fox', 'owl']).toContain(input.avatar.image);
		expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ id: 'made' }), true);
	});

	it('copies a bot under a name of its own, its tasks as new ones', async () => {
		await show({ from: bot({ tasks: [task('news', 'Read the news', { trigger: { kind: 'webhook' } })], disabled: true, tools: ['read'] }) });
		expect(field('Name')).toHaveValue('Adam copy');
		await page('Create');
		await settle();
		const [input] = bots.create.mock.calls[0];
		expect(input).toMatchObject({ name: 'Adam copy', detail: 'Developer', disabled: true, tools: ['read', ...BOT_ALWAYS_TOOLS], tasks: [{ text: 'Read the news', trigger: { kind: 'webhook' } }] });
		expect(input.tasks[0].id).not.toBe('news');
		expect(bots.update).not.toHaveBeenCalled();
	});

	it('lets the tasks of a copy wait for the ones of the copy, and for those of other bots as before', async () => {
		const waits = (id: string, text: string, other: string): BotTask => task(id, text, { trigger: { kind: 'task', task: other, on: 'end' } });
		await show({ from: bot({ tasks: [waits('brief', 'Write the brief', 'news'), task('news', 'Read the news'), waits('mail', 'Send the mail', 'of-eve')] }) });
		await page('Create');
		await settle();
		const [brief, news, mail] = bots.create.mock.calls[0][0].tasks;
		expect(news.id).not.toBe('news');
		expect(brief.trigger).toEqual({ kind: 'task', task: news.id, on: 'end' });
		expect(mail.trigger).toEqual({ kind: 'task', task: 'of-eve', on: 'end' });
	});

	it('begins anew each time it opens, without the picture that was still being drawn for the last one', async () => {
		let drawn = (_result: { path: string }): void => undefined;
		createImage.mockReturnValue(new Promise((resolve) => (drawn = resolve)));
		const { update } = await show({});
		await page('Edit avatar');
		type('Character (optional)', 'Gandalf');
		await user.click(screen.getByRole('button', { name: 'Generate' }));
		await settle();
		expect(screen.getByRole('button', { name: 'Generate' })).toBeDisabled();
		await update({ open: false });
		await update({ open: true });
		await act(async () => drawn({ path: 'pictures/gandalf.png' }));
		await page('Edit avatar');
		expect(field('Character (optional)')).toHaveValue('');
		expect(screen.getByRole('button', { name: 'Generate' })).toBeEnabled();
		type('Name', 'Eve');
		await page('Create');
		await settle();
		expect(bots.create.mock.calls[0][0].avatar).not.toHaveProperty('file');
	});

	it('keeps what was typed when the bot could not be made', async () => {
		bots.create.mockRejectedValue(new Error('A bot has that name.'));
		await show({});
		type('Name', 'Eve');
		await page('Create');
		await settle();
		expect(screen.getByRole('alert')).toHaveTextContent('A bot has that name.');
		expect(field('Name')).toHaveValue('Eve');
		await waitFor(() => expect(screen.getByRole('button', { name: 'Create' })).toBeEnabled());
	});
});

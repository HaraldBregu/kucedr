import { api, begins, exits, mark, prints, prompt, resized, sent, settle, terminals } from './terminals';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { frames } from '../../../src/renderer/src/pages/home/terminal/frames';
import { layout, type Layout } from '../../../src/renderer/src/pages/home/terminal/layout';
import { shown } from '../../../src/renderer/src/pages/home/terminal/live';
import { move } from '../../../src/renderer/src/pages/home/terminal/move';
import { near } from '../../../src/renderer/src/pages/home/terminal/near';
import { Recent } from '../../../src/renderer/src/pages/home/terminal/Recent';
import { resize } from '../../../src/renderer/src/pages/home/terminal/resize';
import { swap } from '../../../src/renderer/src/pages/home/terminal/swap';
import { Terminal } from '../../../src/renderer/src/pages/home/terminal/Terminal';
import { Tools } from '../../../src/renderer/src/pages/home/terminal/Tools';
import type { AgentSessionSummary } from '../../../src/shared/agent_types';
import type { ChatProgram } from '../../../src/shared/terminal';
jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));

const showContextMenu = jest.fn();
const confirmDelete = jest.fn();
const bots = { sessions: jest.fn(), start: jest.fn(), pause: jest.fn() };
const wide: Layout = { down: false, size: 0.5, first: 'a', second: { down: true, size: 0.25, first: 'b', second: 'c' } };
const tick = (ms = 20): Promise<void> => act(async () => void (await settle(ms)));
const panes = (): string[] => [...document.querySelectorAll<HTMLElement>('[data-pane]')].map((pane) => pane.dataset.pane!);
const pane = (id: string) => within(document.querySelector<HTMLElement>(`[data-pane="${id}"]`)!);
const command = (id: string, name: Parameters<NonNullable<ReturnType<typeof shown.get>>['run']>[0]): boolean => {
	let ran = false;
	act(() => void (ran = shown.get(id)!.run(name)));
	return ran;
};
async function show(more: Partial<Parameters<typeof Terminal>[0]> = {}) {
	const view = render(<Terminal session="chat" bot="adam" program="claude" cwd="/work" {...more} />);
	act(() => resized());
	await tick();
	return view;
}
async function split(id: string, down = false): Promise<string> {
	const before = panes();
	command(id, down ? 'splitDown' : 'splitRight');
	await tick();
	act(() => resized());
	await tick();
	return panes().find((other) => !before.includes(other))!;
}

beforeEach(() => {
	terminals();
	localStorage.clear();
	for (const mock of Object.values(bots)) mock.mockReset().mockResolvedValue(undefined);
	bots.sessions.mockResolvedValue([]);
	showContextMenu.mockReset().mockResolvedValue(null);
	confirmDelete.mockReset().mockResolvedValue(false);
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu, confirmDelete } });
	Object.defineProperty(window, 'bots', { configurable: true, value: bots });
	Object.defineProperty(window, 'agent', { configurable: true, value: { onSessionsChanged: () => () => undefined } });
});

afterEach(() => jest.restoreAllMocks());

describe('the places of panes', () => {
	it('split and close, the rest taking the room', () => {
		const two = layout('a', 'a', { id: 'b', down: true })!;
		expect(two).toEqual({ down: true, size: 0.5, first: 'a', second: 'b' });
		expect(layout(two, 'x')).toEqual(two);
		expect(layout(wide, 'b')).toEqual({ down: false, size: 0.5, first: 'a', second: 'c' });
		expect(layout(wide, 'a')).toEqual({ down: true, size: 0.25, first: 'b', second: 'c' });
		expect(layout('a', 'a')).toBeUndefined();
	});

	it('are worked out in percent of the terminal', () => {
		expect(frames(wide)).toEqual([
			{ id: 'a', left: 0, top: 0, width: 50, height: 100 },
			{ id: 'b', left: 50, top: 0, width: 50, height: 25 },
			{ id: 'c', left: 50, top: 25, width: 50, height: 75 },
		]);
		expect(resize(wide, '1', 0.4)).toMatchObject({ size: 0.5, second: { size: 0.4 } });
		expect(resize(wide, '', 0.3)).toMatchObject({ size: 0.3, second: { size: 0.25 } });
		expect(frames(swap(wide, 'a', 'c')).map(({ id }) => id)).toEqual(['c', 'b', 'a']);
	});

	it.each([
		['a', 'right', 'c'],
		['b', 'left', 'a'],
		['b', 'down', 'c'],
		['c', 'up', 'b'],
		['a', 'left', undefined],
		['x', 'left', undefined],
	] as const)('lead from %s %s to %s', (from, way, to) => {
		expect(near(frames(wide), from, way)).toBe(to);
	});

	it('change their order in a list', () => {
		expect(move(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a']);
		expect(move(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
		expect(move(['a', 'b'], 'x', 'a')).toEqual(['a', 'b']);
	});
});

describe("a bot's terminal", () => {
	it('splits into a session of its own of the bot, once that has started', async () => {
		await show();
		const added = await split('chat');
		expect(bots.start).toHaveBeenCalledWith('adam', added, 'claude');
		expect(panes()).toEqual(['chat', added]);
		expect(api.create).toHaveBeenLastCalledWith(expect.objectContaining({ id: added, session: added, program: 'claude', cwd: '/work' }));

		bots.start.mockRejectedValue(new Error('The bot is switched off.'));
		expect(await split('chat')).toBeUndefined();
		expect(panes()).toEqual(['chat', added]);
	});

	it('keeps its own pane, and asks before one at work is closed', async () => {
		await show();
		const added = await split('chat');
		command('chat', 'close');
		await tick();
		expect(api.kill).not.toHaveBeenCalled();

		await act(() => prints(added, '\x1b]0;⠋ Fix the login\x07'));
		command(added, 'close');
		await tick();
		expect(confirmDelete.mock.calls).toEqual([['Kill the terminal?', 'Still running: Fix the login']]);
		expect(panes()).toEqual(['chat', added]);
		expect(api.kill).not.toHaveBeenCalled();

		confirmDelete.mockResolvedValue(true);
		command(added, 'close');
		await tick();
		expect(api.kill.mock.calls).toEqual([[{ id: added }]]);
		expect(panes()).toEqual(['chat']);
	});

	it('closes one that rests without a question', async () => {
		await show();
		const added = await split('chat');
		command(added, 'close');
		await tick();
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
		expect(api.kill.mock.calls).toEqual([[{ id: added }]]);
		expect(panes()).toEqual(['chat']);
	});

	it('shows one pane alone and all of them again, none of them ended', async () => {
		await show();
		const added = await split('chat');
		await userEvent.click(pane(added).getByRole('button', { name: 'Maximize Pane' }));
		expect(document.querySelector('[data-pane="chat"]')!.parentElement).toHaveClass('hidden');
		expect(document.querySelector(`[data-pane="${added}"]`)!.parentElement).not.toHaveClass('hidden');
		await userEvent.click(pane(added).getByRole('button', { name: 'Restore Panes' }));
		expect(document.querySelector('[data-pane="chat"]')!.parentElement).not.toHaveClass('hidden');
		expect(api.kill).not.toHaveBeenCalled();
		expect(api.detach).not.toHaveBeenCalled();
	});

	it('is laid out as before when its chat is opened again, without the panes whose sessions are gone', async () => {
		const { unmount } = await show();
		const [one, two] = [await split('chat'), await split('chat', true)];
		unmount();
		expect(api.detach).toHaveBeenCalledTimes(3);
		bots.sessions.mockResolvedValue([{ id: 'chat' }, { id: two }]);
		await show();
		expect(panes().sort()).toEqual(['chat', two].sort());
		expect(panes()).not.toContain(one);
	});

	it('leaves the panes of other chats alone', async () => {
		localStorage.setItem('terminal-panes', JSON.stringify([wide]));
		await show();
		await split('chat');
		const kept = JSON.parse(localStorage.getItem('terminal-panes')!);
		expect(kept).toHaveLength(2);
		expect(kept[0]).toEqual(wide);
	});

	it('tells that it became the shell of the user and starts its program again when asked', async () => {
		await show();
		act(() => exits({ id: 'chat', exitCode: 0 }));
		await tick();
		const shell = api.create.mock.calls[1][0].id;
		expect(screen.getByText('claude exited, this is your shell')).toBeInTheDocument();
		await userEvent.click(screen.getByRole('button', { name: 'Start claude again' }));
		act(() => resized());
		await tick();
		expect(api.kill).toHaveBeenCalledWith({ id: shell });
		expect(api.create).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'chat', program: 'claude' }));
		expect(screen.queryByText('claude exited, this is your shell')).not.toBeInTheDocument();
	});

	it('goes on only for the chat that is resumed', async () => {
		bots.sessions.mockResolvedValue([{ id: 'chat', bot: 'adam', program: 'claude', paused: true }] as Partial<AgentSessionSummary>[]);
		await show();
		await userEvent.click(pane('chat').getByRole('button', { name: 'Resume' }));
		expect(bots.pause).toHaveBeenCalledWith('adam', false, { session: 'chat' });
	});
});

describe('a shell of the workspace', () => {
	it('splits into a shell in the same folder without a bot', async () => {
		await show({ bot: undefined, program: undefined, first: () => ({ folder: '/work/site', shell: 'fish' }) });
		const added = await split('chat');
		expect(bots.start).not.toHaveBeenCalled();
		const [request] = api.create.mock.lastCall!;
		expect(request).toMatchObject({ id: added, session: added, cwd: '/work/site', shell: 'zsh' });
		expect(request).not.toHaveProperty('program');
	});

	it.each([
		['a program', { program: 'claude' as const }],
		['the shell of the user', { bot: undefined, program: undefined }],
	])('can be shown alone from its menu only while there are others, with %s in it', async (_name, more) => {
		await show(more);
		const alone = async (id: string): Promise<boolean | undefined> => {
			fireEvent.contextMenu(shown.get(id)!.element);
			await tick();
			return showContextMenu.mock.lastCall![0].find(({ label }: { label?: string }) => label === 'Maximize or Restore').enabled;
		};
		expect(await alone('chat')).toBe(false);
		await split('chat');
		expect(await alone('chat')).toBe(true);
	});

	it('asks before several pasted lines run one by one', async () => {
		await show({ bot: undefined, program: undefined });
		act(() => shown.get('chat')!.insert('rm a\nrm b'));
		await tick();
		const asked = screen.getByRole('dialog');
		expect(asked).toHaveTextContent('Paste 2 lines?');
		await userEvent.click(within(asked).getByRole('button', { name: 'Cancel' }));
		await tick();
		expect(sent()).toBe('');
	});
});

describe('Recent Commands', () => {
	const setup = async (program?: ChatProgram): Promise<void> => {
		await show({ bot: undefined, program });
		const now = jest.spyOn(Date, 'now');
		for (const [at, folder, text] of [[1, '/work', 'npm test'], [2, "/work/it's here", 'git status'], [3, '/work', 'npm test'], [4, '/work', 'ls']] as const) {
			now.mockReturnValue(at);
			await act(() => prints('chat', `\x1b]7;file://${encodeURI(folder)}\x07${begins(text)}${mark('D;0')}`));
		}
		await act(() => prints('chat', prompt));
		now.mockRestore();
	};
	const list = (name: string): string[] => within(screen.getByRole('group', { name })).getAllByRole('option').map((option) => option.textContent ?? '');

	it('are not offered before one was run', async () => {
		await show({ bot: undefined, program: undefined });
		expect(command('chat', 'recent')).toBe(false);
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('list each command and folder once, the latest first', async () => {
		await setup();
		expect(command('chat', 'recent')).toBe(true);
		expect(list('Commands')).toEqual(['ls', 'npm test', 'git status']);
		expect(list('Folders')).toEqual(['/work', "/work/it's here"]);
	});

	it('put the picked one at the prompt, not run', async () => {
		await setup();
		command('chat', 'recent');
		fireEvent.change(screen.getByRole('combobox'), { target: { value: 'npm' } });
		expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['npm test']);
		await userEvent.click(screen.getByRole('option', { name: 'npm test' }));
		await tick();
		expect(sent()).toBe('npm test');
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	});

	it('go to a folder by its name in one piece', async () => {
		await setup();
		command('chat', 'recent');
		await userEvent.click(screen.getByRole('option', { name: "/work/it's here" }));
		await tick();
		expect(sent()).toMatch(/^cd (?:'\/work\/it'\\''s here'|"\/work\/it's here")$/);
	});

	it('go to the terminal they were opened for', async () => {
		await setup();
		const onClose = jest.fn();
		render(<Recent session="gone" onClose={onClose} />);
		await userEvent.click(screen.getByRole('option', { name: 'ls' }));
		await tick();
		await waitFor(() => expect(onClose).toHaveBeenCalled());
		expect(sent()).toBe('');
	});
});

describe('a command', () => {
	const ran = async (program?: ChatProgram): Promise<void> => {
		await show({ bot: undefined, program });
		await act(() => prints('chat', `${begins('npm test')}2 failed\r\n${mark('D;1')}${prompt}`));
	};
	const labels = (): string[] => showContextMenu.mock.lastCall![0].map(({ label }: { label?: string }) => label).filter(Boolean);

	it.each<[ChatProgram | undefined, boolean]>([
		[undefined, true],
		['claude', false],
	])('can be asked about in the chat only where there is one beside it (%s)', async (program, expected) => {
		const asked = jest.fn();
		const listen = (event: Event): void => void asked((event as CustomEvent<string>).detail);
		window.addEventListener('kucedr:ask-chat', listen);
		await ran(program);
		const live = shown.get('chat')!;
		const tools = within(render(<Tools live={live} block={live.track.blocks[0]} style={{}} />, { container: document.body.appendChild(document.createElement('div')) }).container);
		await userEvent.click(tools.getByRole('button', { name: 'More Actions' }));
		expect(labels().includes('Ask in Chat')).toBe(expected);
		const ask = screen.queryByRole('button', { name: 'Ask in Chat' });
		expect(ask !== null).toBe(expected);
		if (ask) await userEvent.click(ask);
		expect(asked.mock.calls).toEqual(expected ? [['```\n$ npm test (exit code 1)\n2 failed\n```\n']] : []);
		window.removeEventListener('kucedr:ask-chat', listen);
	});

	it('goes back to the prompt for another run, not while one still runs', async () => {
		await ran();
		const live = shown.get('chat')!;
		const { rerender } = render(<Tools live={live} block={live.track.blocks[0]} style={{}} />);
		await userEvent.click(screen.getByRole('button', { name: 'Use Again' }));
		await tick();
		expect(sent()).toBe('npm test');
		await act(() => prints('chat', `npm test\r\n${mark('C')}`));
		rerender(<Tools live={live} block={live.track.blocks[0]} style={{}} />);
		expect(screen.getByRole('button', { name: 'Use Again' })).toBeDisabled();
	});

	it('tells beside it how it ended', async () => {
		await show({ bot: undefined, program: undefined });
		act(() => resized(600));
		await act(() => prints('chat', `${begins('npm test')}${mark('D;1')}${begins('ls')}${mark('D;0')}${begins('top')}${mark('D')}${begins('npm run dev')}`));
		const dots = (): (string | null)[] => screen.getAllByRole('button', { name: /^(npm|ls|top).*: / }).map((dot) => dot.getAttribute('aria-label'));
		expect(dots()).toEqual(['npm test: Failed with exit code 1', 'ls: Done', 'top: Ended', 'npm run dev: Running']);
		await act(() => prints('chat', '\x1b[?1049h'));
		expect(screen.queryByRole('button', { name: /^npm test: / })).not.toBeInTheDocument();
	});
});

describe('the find bar of a terminal', () => {
	it('counts what is found, from the newest, and says when a pattern cannot be read', async () => {
		await show({ bot: undefined, program: undefined });
		await act(() => prints('chat', 'one error\r\ntwo Error\r\nno (match\r\n'));
		expect(command('chat', 'find')).toBe(true);
		const field = screen.getByRole('textbox', { name: 'Find' });
		const told = (): string => within(field.parentElement!).getByRole('status').textContent ?? '';
		await userEvent.type(field, 'error');
		await tick(200);
		expect(told()).toBe('2 of 2');
		await userEvent.keyboard('{Enter}');
		expect(told()).toBe('1 of 2');
		await userEvent.click(screen.getByRole('button', { name: 'Match Case' }));
		expect(told()).toBe('1 of 1');
		await userEvent.clear(field);
		await userEvent.type(field, '(match');
		await tick(200);
		expect(told()).toBe('1 of 1');
		await userEvent.click(screen.getByRole('button', { name: 'Use Regular Expression' }));
		expect(told()).toBe('Not a pattern');
		await userEvent.click(screen.getByRole('button', { name: 'Close' }));
		expect(screen.queryByRole('textbox', { name: 'Find' })).not.toBeInTheDocument();
	});
});

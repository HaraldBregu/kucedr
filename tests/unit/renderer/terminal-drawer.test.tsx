import { api, begins, exits, mark, prints, resized, settle, terminals } from './terminals';
import { useEffect, useLayoutEffect, useState } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes, useLocation, useNavigate, type NavigateFunction } from 'react-router-dom';
import { placeOf } from '../../../src/renderer/src/chat/place';
import { ChatSessionContext } from '../../../src/renderer/src/contexts/chat-session';
import { useShells } from '../../../src/renderer/src/pages/home/terminal/context';
import { holder } from '../../../src/renderer/src/pages/home/terminal/holder';
import { frames } from '../../../src/renderer/src/pages/home/terminal/frames';
import { shown } from '../../../src/renderer/src/pages/home/terminal/live';
import type { Layout as Panes } from '../../../src/renderer/src/pages/home/terminal/layout';
import { Shells } from '../../../src/renderer/src/pages/home/terminal/Shells';
import { slot } from '../../../src/renderer/src/pages/home/terminal/slot';
import { Layout } from '../../../src/renderer/src/pages/settings/Layout';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import type { WorkspaceInfo } from '../../../src/shared/workspaces_types';
import type { ContextMenuDescriptor } from '../../../src/shared/apptypes';
jest.mock('marked', () => jest.requireActual('../../../node_modules/marked/lib/marked.umd.js'));

jest.mock('../../../src/renderer/src/pages/settings/Breadcrumb', () => ({ SettingsBreadcrumb: () => null }));
jest.mock('../../../src/renderer/src/pages/settings/Sidebar', () => ({ SettingsSidebar: () => null }));

const showContextMenu = jest.fn();
const confirmDelete = jest.fn();
const shells = jest.fn();
const workspaces = [{ id: 'default', name: 'Personal', folder: '/home/me' }, { id: 'work', name: 'Work', folder: '/work' }] as WorkspaceInfo[];

let navigate: NavigateFunction;
function Page() {
	const { open, start, show } = useShells();
	const location = useLocation();
	const [below, setBelow] = useState(location);
	if (below !== location && !location.pathname.startsWith('/settings')) setBelow(location);
	const go = useNavigate();
	useEffect(() => {
		if (open) start();
	}, [open, start]);
	useLayoutEffect(() => {
		navigate = go;
	}, [go]);
	return (
		<>
			<output data-testid="open">{String(open)}</output>
			<output data-testid="place">{location.pathname}</output>
			<output data-testid="key">{placeOf(location)}</output>
			<Routes>
				<Route element={<Outlet context={below} />}>
					<Route path="/settings/*" element={<Layout />} />
					<Route path="*" element={null} />
				</Route>
			</Routes>
			<button type="button" onClick={show}>
				Terminal
			</button>
		</>
	);
}
const app = (current: string, place = '/home', spaces = workspaces) => (
	<MemoryRouter initialEntries={[place]}>
		<SpacesContext.Provider value={{ current, workspaces: spaces, select: async () => undefined }}>
			<ChatSessionContext.Provider value={{ sessionId: 'one', setSessionId: () => undefined }}>
				<Shells>
					<Page />
				</Shells>
			</ChatSessionContext.Provider>
		</SpacesContext.Provider>
	</MemoryRouter>
);
const tick = (ms = 20): Promise<void> => act(async () => void (await settle(ms)));
const drawn = async (): Promise<void> => {
	for (const { id } of workspaces) document.body.append(holder(id), slot(id, 'bar'), slot(id, 'title'));
	act(() => resized());
	await tick();
};
async function show(current = 'default', place?: string) {
	const view = render(app(current, place));
	await drawn();
	return {
		...view,
		go: async (next: string, spaces = workspaces) => {
			view.rerender(app(next, undefined, spaces));
			await drawn();
		},
	};
}
const start = async (): Promise<void> => {
	await userEvent.click(screen.getByRole('button', { name: 'Terminal' }));
	await drawn();
};
const title = (workspace = 'default') => within(slot(workspace, 'title')).queryByRole('button', { name: /^Terminal sessions/ });
// The list that drops down from the title of the open drawer.
const list = async (workspace = 'default') => {
	if (!screen.queryByRole('dialog', { name: 'Terminal sessions' })) await userEvent.click(title(workspace)!);
	return within(await screen.findByRole('dialog', { name: 'Terminal sessions' }));
};
const items = async (workspace?: string): Promise<HTMLElement[]> => (title(workspace) ? (await list(workspace)).getAllByRole('listitem') : []);
const rows = async (workspace?: string): Promise<string[]> => (await items(workspace)).map((row) => row.textContent ?? '');
const entry = (row: HTMLElement): HTMLElement => within(row).getAllByRole('button')[0];
const marks = async (): Promise<(string | null)[]> => (await items()).map((row) => entry(row).getAttribute('aria-current'));
const bar = (name: string, workspace = 'default'): Promise<void> => userEvent.click(within(slot(workspace, 'bar')).getByRole('button', { name })).then(drawn);
const made = (): string[] => api.create.mock.calls.map(([{ id }]) => id);
type Item = { id?: string; label?: string; items?: Item[] };
const picks = (label: string): void => {
	showContextMenu.mockImplementationOnce(async (items: ContextMenuDescriptor[]) => {
		const find = (all: readonly Item[]): Item | undefined => all.flatMap((item) => (item.label === label ? [item] : item.items ? [find(item.items)] : [])).find(Boolean);
		const found = find(items as Item[]);
		if (!found?.id) throw new Error(`No ${label}`);
		return found.id;
	});
};
const menu = async (row: number, label: string): Promise<void> => {
	const target = (await items())[row];
	picks(label);
	fireEvent.contextMenu(target);
	await tick();
	await drawn();
};

beforeEach(() => {
	terminals();
	localStorage.clear();
	showContextMenu.mockReset().mockResolvedValue(null);
	confirmDelete.mockReset().mockResolvedValue(false);
	shells.mockReset().mockResolvedValue(['zsh', 'fish']);
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu, confirmDelete } });
	Object.defineProperty(window, 'bots', { configurable: true, value: { sessions: async () => [] } });
	Object.defineProperty(window, 'agent', { configurable: true, value: { onSessionsChanged: () => () => undefined } });
	Object.assign(window.terminalAPI, { shells });
});
afterEach(() => {
	jest.restoreAllMocks();
	for (const { id } of workspaces) for (const element of [holder(id), slot(id, 'bar'), slot(id, 'title')]) element.remove();
});

it('starts no shell before one is asked for, then one in the folder of the workspace', async () => {
	await show('work');
	expect(api.create).not.toHaveBeenCalled();
	await start();
	expect(api.create.mock.calls.map(([{ cwd }]) => cwd)).toEqual(['/work']);
	expect(screen.getByTestId('open')).toHaveTextContent('true');
});

it('keeps the shells of others running while one shows', async () => {
	await show();
	await start();
	await bar('New Terminal');
	picks('fish');
	await bar('New Terminal on Another Shell');
	expect(api.create.mock.calls.map(([{ shell }]) => shell)).toEqual([undefined, undefined, 'fish']);
	expect(await rows()).toHaveLength(3);
	expect(await marks()).toEqual([null, null, 'true']);
	await userEvent.click(entry((await items())[0]));
	expect(await marks()).toEqual(['true', null, null]);
	expect(document.querySelectorAll('[data-pane]')).toHaveLength(3);
	expect(api.detach).not.toHaveBeenCalled();
	expect(api.kill).not.toHaveBeenCalled();
});

it('lays out the same terminals after a reload, by the names they were given', async () => {
	const first = await show();
	await start();
	await bar('New Terminal');
	const before = made();
	await menu(0, 'Rename');
	await userEvent.clear((await list()).getByRole('textbox', { name: 'Rename' }));
	await userEvent.keyboard('Server{Enter}');
	await tick();
	first.unmount();
	expect(api.kill).not.toHaveBeenCalled();
	api.create.mockClear();
	await show();
	expect(made().sort()).toEqual([...before].sort());
	expect((await rows())[0]).toContain('Server');
	expect(screen.getByTestId('open')).toHaveTextContent('true');
});

it('keeps of a command only the name of its program, as the rest can be secret', async () => {
	await show();
	await start();
	const [id] = made();
	await act(() => prints(id, `\x1b]7;file:///work/site\x07${begins('TOKEN=hunter2 deploy --password hunter3')}`));
	const kept = JSON.parse(localStorage.getItem('terminal-last')!);
	expect(kept[id]).toMatchObject({ name: 'deploy', running: true, folder: '/work/site' });
	expect(JSON.stringify({ ...localStorage })).not.toMatch(/hunter/);
	await act(() => prints(id, mark('D;0')));
	expect(JSON.parse(localStorage.getItem('terminal-last')!)[id]).toMatchObject({ running: false });
});

it('asks before a terminal at work is killed, not before one at rest', async () => {
	await show();
	await start();
	await bar('New Terminal');
	const [busy, idle] = made();
	await act(() => prints(busy, begins('npm run dev')));
	await menu(1, 'Kill Terminal');
	expect(confirmDelete).not.toHaveBeenCalled();
	expect(api.kill.mock.calls).toEqual([[{ id: idle }]]);
	expect(await rows()).toHaveLength(1);

	await menu(0, 'Kill Terminal');
	expect(confirmDelete.mock.calls).toEqual([['Kill the terminal?', 'Still running: npm run dev']]);
	expect(await rows()).toHaveLength(1);
	confirmDelete.mockResolvedValue(true);
	await menu(0, 'Kill Terminal');
	await waitFor(() => expect(screen.getByTestId('open')).toHaveTextContent('false'));
	expect(api.kill.mock.calls).toEqual([[{ id: idle }], [{ id: busy }]]);
	expect(await rows()).toEqual([]);
});

it('kills all of them after one question that names what still runs', async () => {
	await show();
	await start();
	await bar('New Terminal');
	await bar('New Terminal');
	const [one, two, three] = made();
	await act(() => prints(one, begins('npm run dev')));
	await act(() => prints(three, begins('tail -f log')));
	confirmDelete.mockResolvedValue(true);
	picks('Kill All Terminals');
	await bar('More Actions');
	expect(confirmDelete.mock.calls).toEqual([['Kill the terminal?', 'Still running: npm run dev, tail -f log']]);
	await waitFor(() => expect(api.kill.mock.calls.map(([{ id }]) => id).sort()).toEqual([one, two, three].sort()));
	expect(await rows()).toEqual([]);
});

it('moves a split pane into a terminal of its own, its shell running on', async () => {
	await show();
	await start();
	await menu(0, 'Split Terminal');
	const [first, second] = made();
	expect((await rows()).map((row) => row[0])).toEqual([expect.not.stringMatching(/[├└]/), '├', '└']);
	const live = shown.get(second);
	await menu(2, 'Unsplit Terminal');
	expect((await rows()).join()).not.toMatch(/[├└]/);
	expect(await rows()).toHaveLength(2);
	expect(api.kill).not.toHaveBeenCalled();
	expect(live).toBeDefined();
	expect(JSON.parse(localStorage.getItem('terminal-drawer')!).groups).toEqual([first, second]);
	expect(document.querySelectorAll('[data-pane]')).toHaveLength(2);
});

it('changes places by dragging one onto another', async () => {
	await show();
	await start();
	await bar('New Terminal');
	const [one, two] = made();
	const dataTransfer = { types: ['application/x-kucedr-terminal'], getData: () => two, setData: jest.fn() };
	const [target] = await items();
	fireEvent.dragOver(target, { dataTransfer });
	fireEvent.drop(target, { dataTransfer });
	expect(JSON.parse(localStorage.getItem('terminal-drawer')!).groups).toEqual([two, one]);
});

it('keeps the terminals of a workspace running while another is open', async () => {
	const { go } = await show();
	await start();
	const [first] = made();
	await go('work');
	expect(screen.getByTestId('open')).toHaveTextContent('false');
	await start();
	expect(title('default')).toBeInTheDocument();
	expect(await rows('work')).toHaveLength(1);
	expect(api.create).toHaveBeenLastCalledWith(expect.objectContaining({ cwd: '/work' }));
	expect(JSON.parse(localStorage.getItem('terminal-drawer@work')!).groups).not.toContain(first);
	await go('default');
	expect(screen.getByTestId('open')).toHaveTextContent('true');
	expect(api.create).toHaveBeenCalledTimes(2);
	expect(api.kill).not.toHaveBeenCalled();
	expect(api.detach).not.toHaveBeenCalled();
});

it('gives way to the chat when a command is asked about there', async () => {
	await show();
	await start();
	act(() => void window.dispatchEvent(new CustomEvent('kucedr:ask-chat', { detail: 'x' })));
	expect(screen.getByTestId('open')).toHaveTextContent('false');
	expect(api.kill).not.toHaveBeenCalled();
});

it.each(['kucedr:ask-chat', 'kucedr:dictate', 'kucedr:focus-chat-input', 'kucedr:show-chat'])('gives way to the chat for what is asked for there with %s', async (event) => {
	await show();
	await start();
	act(() => void window.dispatchEvent(new CustomEvent(event)));
	expect(screen.getByTestId('open')).toHaveTextContent('false');
	expect(title()).toBeInTheDocument();
});

it('gives way to any page gone to, not to the settings over it nor to a corrected address', async () => {
	await show();
	await start();
	const at = (path: string, state?: Record<string, unknown>) => act(async () => navigate(path, { state }));
	await at('/settings/general');
	expect(screen.getByTestId('open')).toHaveTextContent('true');
	await at('/home', { terminal: true });
	expect(screen.getByTestId('open')).toHaveTextContent('true');
	await at('/bots/ada/one');
	expect(screen.getByTestId('open')).toHaveTextContent('false');
	await userEvent.click(screen.getByRole('button', { name: 'Terminal' }));
	expect(screen.getByTestId('place')).toHaveTextContent('/bots/ada/one');
	expect(screen.getByTestId('open')).toHaveTextContent('true');
	await at('/home');
	expect(screen.getByTestId('open')).toHaveTextContent('false');
	expect(api.kill).not.toHaveBeenCalled();
});

it('stays open when the settings over it close, and when only the address of its page is corrected', async () => {
	const place = (): string => screen.getByTestId('key').textContent!;
	await show();
	await start();
	await act(async () => navigate('/bots/ada/one', { replace: true, state: { place: place() } }));
	expect(screen.getByTestId('open')).toHaveTextContent('true');
	const before = place();
	await act(async () => navigate('/settings/general'));
	fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
	await drawn();
	expect(screen.getByTestId('place')).toHaveTextContent('/bots/ada/one');
	expect(place()).toBe(before);
	expect(screen.getByTestId('open')).toHaveTextContent('true');
});

it('gives the chat back also in the workspace a navigation goes on to', async () => {
	const { go } = await show('work');
	await start();
	await go('default');
	await act(async () => navigate('/home', { state: { workspace: 'work' } }));
	await go('work');
	expect(screen.getByTestId('open')).toHaveTextContent('false');
	expect(title('work')).toBeInTheDocument();
});

it('starts a second window on the chat, and leaves the terminal of the first as it was kept', async () => {
	localStorage.setItem('terminal-open', JSON.stringify({ default: true, work: true }));
	const { go } = await show('default', '/');
	expect(screen.getByTestId('open')).toHaveTextContent('false');
	expect(JSON.parse(localStorage.getItem('terminal-open')!)).toEqual({ default: true, work: true });
	await go('work');
	await start();
	await bar('Hide Panel', 'work');
	expect(JSON.parse(localStorage.getItem('terminal-open')!)).toEqual({ default: true, work: false });
});

it('goes with its workspace once that is deleted', async () => {
	const { go } = await show('work');
	await start();
	await go('default');
	expect(title('work')).toBeInTheDocument();
	await go('default', workspaces.slice(0, 1));
	expect(title('work')).not.toBeInTheDocument();
	expect(document.querySelectorAll('[data-pane]')).toHaveLength(0);
});

describe('two windows on one workspace', () => {
	const key = 'terminal-drawer';
	const saved = (): { groups: string[]; layouts: Record<string, Panes>; titles: Record<string, string> } => JSON.parse(localStorage.getItem(key)!);
	const other = async (value: object): Promise<void> => {
		const newValue = JSON.stringify({ active: 'x', layouts: {}, titles: {}, ...value });
		localStorage.setItem(key, newValue);
		await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key, newValue })));
	};

	it('list the terminals of each other, with the names they are given', async () => {
		await show();
		await start();
		const [mine] = made();
		localStorage.setItem('terminal-last', JSON.stringify({ theirs: { name: 'vim', running: true } }));
		await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: 'terminal-last', newValue: localStorage.getItem('terminal-last') })));
		await other({ groups: [mine, 'theirs', 'named'], titles: { named: 'Server' } });
		expect(await rows()).toHaveLength(3);
		expect((await rows())[1]).toContain('vim');
		expect((await rows())[2]).toContain('Server');
		expect(saved().groups).toEqual([mine, 'theirs', 'named']);
		expect(await marks()).toContain('true');
	});

	it('take out a terminal the other one killed, but never one whose shell shows here', async () => {
		await show();
		await start();
		const [mine] = made();
		await other({ groups: [mine, 'theirs'] });
		expect(await rows()).toHaveLength(2);
		await other({ groups: [] });
		expect(await rows()).toHaveLength(1);
		expect(saved().groups).toEqual([mine]);
		expect(shown.get(mine)?.shell).toBe('zsh');
		expect(api.kill).not.toHaveBeenCalled();
	});

	it('do not lose a terminal the other one had not heard of when it saved', async () => {
		await show();
		await start();
		const [mine] = made();
		await other({ groups: ['theirs'] });
		expect(await rows()).toHaveLength(2);
		await other({ groups: ['theirs'] });
		expect(saved().groups.flatMap((group) => frames(saved().layouts[group] ?? group).map(({ id }) => id)).sort()).toEqual([mine, 'theirs'].sort());
	});
});

it('closes a shell that ended by itself, and keeps one that could not start to tell why', async () => {
	await show();
	await start();
	await bar('New Terminal');
	const [one, two] = made();
	act(() => exits({ id: two, exitCode: 127 }));
	await tick();
	expect(await rows()).toHaveLength(2);
	expect(screen.getByText('Exited with code 127.')).toBeInTheDocument();
	await act(() => prints(one, begins('exit')));
	act(() => exits({ id: one, exitCode: 0 }));
	await tick();
	expect(await rows()).toHaveLength(1);
	expect(confirmDelete).not.toHaveBeenCalled();
	expect(screen.getByText('Exited with code 127.')).toBeInTheDocument();
});

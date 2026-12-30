import { api, begins, exits, mark, prints, resized, settle, terminals } from './terminals';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { useShells } from '../../../src/renderer/src/pages/home/terminal/context';
import { holder } from '../../../src/renderer/src/pages/home/terminal/holder';
import { shown } from '../../../src/renderer/src/pages/home/terminal/live';
import { Shells } from '../../../src/renderer/src/pages/home/terminal/Shells';
import { slot } from '../../../src/renderer/src/pages/home/terminal/slot';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import type { WorkspaceInfo } from '../../../src/shared/workspaces_types';
import type { ContextMenuDescriptor } from '../../../src/shared/apptypes';

const showContextMenu = jest.fn();
const shells = jest.fn();
const workspaces = [{ id: 'default', name: 'Personal', folder: '/home/me' }, { id: 'work', name: 'Work', folder: '/work' }] as WorkspaceInfo[];

function Page() {
	const { open, setOpen, add } = useShells();
	return (
		<>
			<output data-testid="open">{String(open)}</output>
			<button type="button" onClick={() => (setOpen(true), add())}>
				Terminal
			</button>
		</>
	);
}
const app = (current: string) => (
	<MemoryRouter>
		<SpacesContext.Provider value={{ current, workspaces, select: async () => undefined }}>
			<Shells>
				<Page />
			</Shells>
		</SpacesContext.Provider>
	</MemoryRouter>
);
const tick = (ms = 20): Promise<void> => act(async () => void (await settle(ms)));
const drawn = async (): Promise<void> => {
	for (const { id } of workspaces) document.body.append(holder(id), slot(id, 'bar'), slot(id, 'list'));
	act(() => resized());
	await tick();
};
async function show(current = 'default') {
	const view = render(app(current));
	await drawn();
	return {
		...view,
		go: async (next: string) => {
			view.rerender(app(next));
			await drawn();
		},
	};
}
const start = async (): Promise<void> => {
	await userEvent.click(screen.getByRole('button', { name: 'Terminal' }));
	await drawn();
};
const list = (workspace = 'default') => within(slot(workspace, 'list'));
const rows = (workspace?: string): string[] => list(workspace).queryAllByRole('listitem').map((row) => row.textContent ?? '');
const bar = (name: string): Promise<void> => userEvent.click(within(slot('default', 'bar')).getByRole('button', { name })).then(drawn);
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
	picks(label);
	fireEvent.contextMenu(list().getAllByRole('listitem')[row]);
	await tick();
	await drawn();
};

beforeEach(() => {
	terminals();
	localStorage.clear();
	showContextMenu.mockReset().mockResolvedValue(null);
	shells.mockReset().mockResolvedValue(['zsh', 'fish']);
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu } });
	Object.defineProperty(window, 'bots', { configurable: true, value: { sessions: async () => [] } });
	Object.defineProperty(window, 'agent', { configurable: true, value: { onSessionsChanged: () => () => undefined } });
	Object.assign(window.terminalAPI, { shells });
});
afterEach(() => {
	jest.restoreAllMocks();
	for (const { id } of workspaces) for (const element of [holder(id), slot(id, 'bar'), slot(id, 'list')]) element.remove();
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
	expect(rows()).toHaveLength(3);
	expect(list().getAllByRole('button').map((row) => row.getAttribute('aria-current'))).toEqual([null, null, 'true']);
	await userEvent.click(list().getAllByRole('button')[0]);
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
	await userEvent.clear(list().getByRole('textbox', { name: 'Rename' }));
	await userEvent.keyboard('Server{Enter}');
	await tick();
	first.unmount();
	expect(api.kill).not.toHaveBeenCalled();
	api.create.mockClear();
	await show();
	expect(made().sort()).toEqual([...before].sort());
	expect(rows()[0]).toContain('Server');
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
	expect(api.kill.mock.calls).toEqual([[{ id: idle }]]);
	expect(rows()).toHaveLength(1);

	await menu(0, 'Kill Terminal');
	expect(screen.getByRole('dialog')).toHaveTextContent('Still running: npm run dev');
	await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
	expect(rows()).toHaveLength(1);
	await menu(0, 'Kill Terminal');
	await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Kill Terminal' }));
	await waitFor(() => expect(screen.getByTestId('open')).toHaveTextContent('false'));
	expect(api.kill.mock.calls).toEqual([[{ id: idle }], [{ id: busy }]]);
	expect(rows()).toEqual([]);
});

it('kills all of them after one question that names what still runs', async () => {
	await show();
	await start();
	await bar('New Terminal');
	await bar('New Terminal');
	const [one, two, three] = made();
	await act(() => prints(one, begins('npm run dev')));
	await act(() => prints(three, begins('tail -f log')));
	picks('Kill All Terminals');
	await bar('More Actions');
	expect(screen.getByRole('dialog')).toHaveTextContent('Still running: npm run dev, tail -f log');
	await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Kill Terminal' }));
	await waitFor(() => expect(api.kill.mock.calls.map(([{ id }]) => id).sort()).toEqual([one, two, three].sort()));
	expect(rows()).toEqual([]);
});

it('moves a split pane into a terminal of its own, its shell running on', async () => {
	await show();
	await start();
	await menu(0, 'Split Terminal');
	const [first, second] = made();
	expect(rows()[0]).toContain('┌');
	expect(rows()[1]).toContain('└');
	const live = shown.get(second);
	await menu(1, 'Unsplit Terminal');
	expect(rows().join()).not.toMatch(/[┌└]/);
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
	const [target] = list().getAllByRole('listitem');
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
	expect(rows('default')).toHaveLength(1);
	expect(rows('work')).toHaveLength(1);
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

it('closes a shell that ended by itself, and keeps one that could not start to tell why', async () => {
	await show();
	await start();
	await bar('New Terminal');
	const [one, two] = made();
	act(() => exits({ id: two, exitCode: 127 }));
	await tick();
	expect(rows()).toHaveLength(2);
	expect(screen.getByText('Exited with code 127.')).toBeInTheDocument();
	await act(() => prints(one, begins('exit')));
	act(() => exits({ id: one, exitCode: 0 }));
	await tick();
	expect(rows()).toHaveLength(1);
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	expect(screen.getByText('Exited with code 127.')).toBeInTheDocument();
});

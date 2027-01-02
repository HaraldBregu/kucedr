import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { WorkspaceChangeEvent } from '../../../src/shared/agent_types';
import { workspacePathDrag } from '../../../src/renderer/src/pages/workspace/drag';
import { WorkspaceSidebar } from '../../../src/renderer/src/pages/workspace/Sidebar';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';

jest.mock('react-i18next', () => ({
	useTranslation: () => ({
		t: (key: string, fallback?: string | { name?: string }): string => {
			if (typeof fallback === 'string') return fallback;
			return fallback?.name ? `${key} ${fallback.name}` : key;
		},
	}),
}));

jest.mock('../../../src/renderer/src/components/app/SidebarFooter', () => ({
	AppSidebarFooter: () => <div data-slot="sidebar-footer" />,
}));

const listWorkspaceFiles = jest.fn();
const createWorkspaceFile = jest.fn();
const createWorkspaceDirectory = jest.fn();
const renameWorkspaceEntry = jest.fn();
const revealWorkspaceEntry = jest.fn();
const deleteWorkspaceFile = jest.fn();
const deleteWorkspaceDirectory = jest.fn();
const showContextMenu = jest.fn();
const confirmDelete = jest.fn();
const confirmSwitch = jest.fn();
const transferWorkspaceEntry = jest.fn();
const moveWorkspaceEntry = jest.fn();
let workspaceChanged: ((event: WorkspaceChangeEvent) => void) | undefined;

beforeEach(() => {
	jest.resetAllMocks();
	workspaceChanged = undefined;
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			listWorkspaceFiles,
			createWorkspaceFile,
			createWorkspaceDirectory,
			renameWorkspaceEntry,
			revealWorkspaceEntry,
			deleteWorkspaceFile,
			deleteWorkspaceDirectory,
			transferWorkspaceEntry,
			moveWorkspaceEntry,
			onWorkspaceChanged: (callback: (event: WorkspaceChangeEvent) => void) => {
				workspaceChanged = callback;
				return () => { workspaceChanged = undefined; };
			},
		},
	});
	Object.defineProperty(window, 'win', {
		configurable: true,
		value: { showContextMenu, confirmDelete, confirmSwitch },
	});
	confirmDelete.mockResolvedValue(true);
});

it('shows a Back to home button in the sidebar header', async () => {
	listWorkspaceFiles.mockResolvedValue([]);
	render(<MemoryRouter><WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={jest.fn()} onEntryDeleted={jest.fn()} selectedPath={null} /></MemoryRouter>);

	expect(screen.getByRole('button', { name: 'Back to home' })).toBeInTheDocument();
	await screen.findByText('Workspace is empty.');
});

it('refreshes the tree for file additions but not content changes', async () => {
	listWorkspaceFiles.mockResolvedValue([{ type: 'file', name: 'plan.md', path: 'plan.md' }]);
	render(<MemoryRouter><WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={jest.fn()} onEntryDeleted={jest.fn()} selectedPath={null} /></MemoryRouter>);
	await screen.findByRole('button', { name: 'plan.md' });
	act(() => workspaceChanged?.({ type: 'change', path: 'plan.md' }));
	await new Promise((resolve) => setTimeout(resolve, 150));
	expect(listWorkspaceFiles).toHaveBeenCalledTimes(1);
	act(() => workspaceChanged?.({ type: 'add', path: 'new.md' }));
	await waitFor(() => expect(listWorkspaceFiles).toHaveBeenCalledTimes(2));
});

it('creates, renames, and deletes a file through the right click menu', async () => {
	const user = userEvent.setup();
	const onFileSelect = jest.fn();
	const onEntryRenamed = jest.fn();
	const onEntryDeleted = jest.fn();
	listWorkspaceFiles
		.mockResolvedValueOnce([])
		.mockResolvedValueOnce([{ type: 'file', name: 'draft.md', path: 'draft.md' }])
		.mockResolvedValueOnce([{ type: 'file', name: 'final.md', path: 'final.md' }])
		.mockResolvedValueOnce([]);
	createWorkspaceFile.mockResolvedValue('draft.md');
	renameWorkspaceEntry.mockResolvedValue('final.md');
	deleteWorkspaceFile.mockResolvedValue(undefined);
	showContextMenu
		.mockResolvedValueOnce('create-file')
		.mockResolvedValueOnce('rename')
		.mockResolvedValueOnce('delete');

	render(
		<MemoryRouter>
			<WorkspaceSidebar
				onFileSelect={onFileSelect}
				onEntryRenamed={onEntryRenamed}
				onEntryDeleted={onEntryDeleted}
				selectedPath={null}
			/>
		</MemoryRouter>
	);
	const tree = screen.getByRole('navigation', { name: 'Workspace files' });
	await screen.findByText('Workspace is empty.');
	fireEvent.contextMenu(tree);
	await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'draft.md');
	await user.keyboard('{Enter}');
	await waitFor(() => expect(createWorkspaceFile).toHaveBeenCalledWith('', 'draft.md'));
	expect(onFileSelect).toHaveBeenCalledWith({ type: 'file', name: 'draft.md', path: 'draft.md' });

	fireEvent.contextMenu(await screen.findByRole('button', { name: 'draft.md' }));
	const name = await screen.findByRole('textbox', { name: 'Name' });
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
	await user.clear(name);
	await user.type(name, 'final.md');
	await user.keyboard('{Enter}');
	await waitFor(() => expect(renameWorkspaceEntry).toHaveBeenCalledWith('draft.md', 'final.md'));
	expect(onEntryRenamed).toHaveBeenCalledWith('draft.md', 'final.md');

	fireEvent.contextMenu(await screen.findByRole('button', { name: 'final.md' }));
	await waitFor(() => expect(confirmDelete).toHaveBeenCalled());
	await waitFor(() => expect(deleteWorkspaceFile).toHaveBeenCalledWith('final.md'));
	expect(onEntryDeleted).toHaveBeenCalledWith('final.md');
	await screen.findByText('Workspace is empty.');
});

it('cancels an inline folder rename with Escape', async () => {
	const user = userEvent.setup();
	listWorkspaceFiles.mockResolvedValue([{ type: 'directory', name: 'Notes', path: 'Notes', children: [] }]);
	showContextMenu.mockResolvedValue('rename');
	render(<MemoryRouter><WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={jest.fn()} onEntryDeleted={jest.fn()} selectedPath={null} /></MemoryRouter>);
	const folder = await screen.findByText('Notes');
	fireEvent.contextMenu(folder.closest('summary') as HTMLElement);
	const name = await screen.findByRole('textbox', { name: 'Name' });
	await user.clear(name);
	await user.type(name, 'Journal');
	await user.keyboard('{Escape}');
	expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
	expect(screen.getByText('Notes')).toBeInTheDocument();
	fireEvent.contextMenu(screen.getByText('Notes').closest('summary') as HTMLElement);
	await screen.findByRole('textbox', { name: 'Name' });
	await user.keyboard('{Enter}');
	expect(screen.queryByRole('textbox', { name: 'Name' })).not.toBeInTheDocument();
	expect(renameWorkspaceEntry).not.toHaveBeenCalled();
});

it('creates inside and deletes a folder from its right click menu', async () => {
	const user = userEvent.setup();
	listWorkspaceFiles.mockResolvedValue([
		{ type: 'directory', name: 'Notes', path: 'Notes', children: [] },
	]);
	createWorkspaceDirectory.mockResolvedValue('Notes/New');
	deleteWorkspaceDirectory.mockResolvedValue(undefined);
	showContextMenu.mockResolvedValueOnce('create-folder').mockResolvedValueOnce('delete');
	render(
		<MemoryRouter>
			<WorkspaceSidebar
				onFileSelect={jest.fn()}
				onEntryRenamed={jest.fn()}
				onEntryDeleted={jest.fn()}
				selectedPath={null}
			/>
		</MemoryRouter>
	);
	const folder = await screen.findByText('Notes');
	fireEvent.contextMenu(folder.closest('summary') as HTMLElement);
	await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'New');
	await user.click(screen.getByRole('button', { name: 'Create' }));
	await waitFor(() => expect(createWorkspaceDirectory).toHaveBeenCalledWith('Notes', 'New'));
	fireEvent.contextMenu(folder.closest('summary') as HTMLElement);
	await waitFor(() => expect(deleteWorkspaceDirectory).toHaveBeenCalledWith('Notes'));
});

it('reveals the right-clicked file or folder', async () => {
	listWorkspaceFiles.mockResolvedValue([
		{ type: 'directory', name: 'Notes', path: 'Notes', children: [
			{ type: 'file', name: 'plan.md', path: 'Notes/plan.md' },
		] },
	]);
	revealWorkspaceEntry.mockResolvedValue(undefined);
	showContextMenu.mockResolvedValue('reveal');
	render(<MemoryRouter><WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={jest.fn()} onEntryDeleted={jest.fn()} selectedPath={null} /></MemoryRouter>);
	const folder = await screen.findByText('Notes');
	fireEvent.contextMenu(folder.closest('summary') as HTMLElement);
	await waitFor(() => expect(revealWorkspaceEntry).toHaveBeenCalledWith('Notes'));
	await userEvent.setup().click(folder);
	fireEvent.contextMenu(await screen.findByRole('button', { name: 'plan.md' }));
	await waitFor(() => expect(revealWorkspaceEntry).toHaveBeenCalledWith('Notes/plan.md'));
	expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

describe('several entries', () => {
	const file = (path: string): object => ({ type: 'file', name: path.split('/').at(-1), path });
	const onEntryDeleted = jest.fn();
	const work = { id: 'work', name: 'Work', folder: '/work', missing: false, route: 'direct' as const };
	const show = async (beforeEntryChange?: () => Promise<void>): Promise<ReturnType<typeof userEvent.setup> & { unmount: () => void }> => {
		listWorkspaceFiles.mockResolvedValue([file('a.md'), file('b.md'), file('c.md')]);
		const { unmount } = render(
			<SpacesContext.Provider value={{ current: 'default', workspaces: [{ ...work, id: 'default', name: 'Personal' }, work, { ...work, id: 'gone', name: 'Gone', missing: true }], select: jest.fn() }}>
				<MemoryRouter>
					<WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={jest.fn()} onEntryDeleted={onEntryDeleted} selectedPath={null} beforeEntryChange={beforeEntryChange} />
				</MemoryRouter>
			</SpacesContext.Provider>
		);
		await screen.findByRole('button', { name: 'a.md' });
		return Object.assign(userEvent.setup(), { unmount });
	};
	const pick = async (user: ReturnType<typeof userEvent.setup>): Promise<void> => {
		await user.click(screen.getByRole('button', { name: 'a.md' }));
		fireEvent.click(screen.getByRole('button', { name: 'c.md' }), { ctrlKey: true });
	};

	beforeEach(() => confirmSwitch.mockResolvedValue(true));

	it('are deleted with one question, and none when it is refused', async () => {
		const user = await show();
		await pick(user);
		confirmDelete.mockResolvedValue(false);
		fireEvent.keyDown(screen.getByRole('button', { name: 'c.md' }), { key: 'Delete' });
		await waitFor(() => expect(confirmDelete).toHaveBeenCalledTimes(1));
		await act(async () => undefined);
		expect(deleteWorkspaceFile).not.toHaveBeenCalled();

		confirmDelete.mockResolvedValue(true);
		fireEvent.keyDown(screen.getByRole('button', { name: 'c.md' }), { key: 'Delete' });
		await waitFor(() => expect(deleteWorkspaceFile.mock.calls).toEqual([['a.md'], ['c.md']]));
		expect(onEntryDeleted.mock.calls).toEqual([['a.md'], ['c.md']]);
	});

	it('move to another workspace, where nothing is replaced without asking', async () => {
		const user = await show();
		await pick(user);
		showContextMenu.mockResolvedValue('move:work');
		transferWorkspaceEntry.mockImplementation(async (_path: string, _to: string, _mode: string, collision?: string) => (collision ? 'done' : 'exists'));
		fireEvent.contextMenu(screen.getByRole('button', { name: 'c.md' }));
		const dialog = await screen.findByRole('dialog');
		expect(transferWorkspaceEntry.mock.calls).toEqual([['a.md', 'work', 'move']]);
		await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
		await waitFor(() => expect(transferWorkspaceEntry).toHaveBeenLastCalledWith('c.md', 'work', 'move'));
		await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'workspaceSidebar.keepBoth' }));
		await waitFor(() => expect(transferWorkspaceEntry).toHaveBeenLastCalledWith('c.md', 'work', 'move', 'keep'));
		await waitFor(() => expect(onEntryDeleted.mock.calls).toEqual([['c.md']]));
		expect(JSON.stringify(showContextMenu.mock.calls[0][0])).not.toContain('gone');
	});

	it('stay open here when they are only copied', async () => {
		await show();
		showContextMenu.mockResolvedValue('copy:work');
		transferWorkspaceEntry.mockResolvedValue('done');
		fireEvent.contextMenu(screen.getByRole('button', { name: 'b.md' }));
		await waitFor(() => expect(transferWorkspaceEntry).toHaveBeenCalledWith('b.md', 'work', 'copy'));
		await act(async () => undefined);
		expect(onEntryDeleted).not.toHaveBeenCalled();
	});

	it('are not moved when the question is refused or the open file could not be saved', async () => {
		confirmSwitch.mockResolvedValueOnce(false);
		await show(() => Promise.reject(new Error('Unable to save file.')));
		showContextMenu.mockResolvedValue('move:work');
		fireEvent.contextMenu(screen.getByRole('button', { name: 'b.md' }));
		await waitFor(() => expect(confirmSwitch).toHaveBeenCalledTimes(1));
		fireEvent.contextMenu(screen.getByRole('button', { name: 'b.md' }));
		expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save file.');
		expect(transferWorkspaceEntry).not.toHaveBeenCalled();
	});

	it('are left alone by the menu of another one', async () => {
		const user = await show();
		await pick(user);
		showContextMenu.mockResolvedValue('delete');
		fireEvent.contextMenu(screen.getByRole('button', { name: 'b.md' }));
		await waitFor(() => expect(deleteWorkspaceFile).toHaveBeenCalled());
		await act(async () => undefined);
		expect(deleteWorkspaceFile.mock.calls).toEqual([['b.md']]);
	});

	it('are told about elsewhere when they arrive after the page was left', async () => {
		const notify = jest.fn().mockResolvedValue(undefined);
		Object.defineProperty(window, 'app', { configurable: true, value: { notify } });
		const { unmount } = await show();
		let arrive: (result: string) => void = () => undefined;
		transferWorkspaceEntry.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
		showContextMenu.mockResolvedValue('copy:work');
		fireEvent.contextMenu(screen.getByRole('button', { name: 'b.md' }));
		await waitFor(() => expect(transferWorkspaceEntry).toHaveBeenCalled());
		unmount();
		await act(async () => arrive('done'));
		expect(notify.mock.calls).toEqual([['workspaceSidebar.copyDone b.md']]);
	});

	it('stay when a folder is deleted with the keyboard', async () => {
		listWorkspaceFiles.mockResolvedValue([{ type: 'directory', name: 'old', path: 'old', children: [file('old/x.md')] }, file('a.md')]);
		render(
			<MemoryRouter>
				<WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={jest.fn()} onEntryDeleted={onEntryDeleted} selectedPath={null} />
			</MemoryRouter>
		);
		await userEvent.setup().click(await screen.findByRole('button', { name: 'a.md' }));
		confirmDelete.mockResolvedValue(true);
		fireEvent.keyDown(screen.getByText('old').closest('summary')!, { key: 'Delete' });
		await waitFor(() => expect(deleteWorkspaceDirectory.mock.calls).toEqual([['old']]));
		await act(async () => undefined);
		expect(deleteWorkspaceFile).not.toHaveBeenCalled();
	});

	it('go into the folder they are dropped on, after the open file is saved', async () => {
		const order: string[] = [];
		const onEntryRenamed = jest.fn();
		moveWorkspaceEntry.mockImplementation(async (path: string, folder: string) => {
			order.push(path);
			return `${folder}/${path}`;
		});
		listWorkspaceFiles.mockResolvedValue([{ type: 'directory', name: 'docs', path: 'docs', children: [] }, file('a.md'), file('b.md')]);
		render(
			<MemoryRouter>
				<WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={onEntryRenamed} onEntryDeleted={onEntryDeleted} selectedPath={null} beforeEntryChange={async () => void order.push('saved')} />
			</MemoryRouter>
		);
		const folder = (await screen.findByText('docs')).closest('summary')!;
		fireEvent.drop(folder, { dataTransfer: { types: [], files: [], getData: () => 'a.md\nb.md' } });
		await waitFor(() => expect(onEntryRenamed.mock.calls).toEqual([['a.md', 'docs/a.md'], ['b.md', 'docs/b.md']]));
		expect(order).toEqual(['saved', 'a.md', 'b.md']);
		moveWorkspaceEntry.mockRejectedValueOnce(new Error('docs/a.md already exists.'));
		await act(async () => undefined);
		fireEvent.drop(folder, { dataTransfer: { types: [], files: [], getData: () => 'a.md' } });
		expect(await screen.findByRole('alert')).toHaveTextContent('docs/a.md already exists.');
	});

	it.each([
		['moved', { files: [], getData: () => 'a.md' }, ['a.md', 'docs']],
		['imported', { files: [new File(['x'], 'new.md')], getData: () => '' }, ['docs', ['/outside/new.md']]],
	])('are %s into the folder of the file they are dropped on, not to the root', async (_how, dropped, asked) => {
		const importWorkspaceEntries = jest.fn().mockResolvedValue([]);
		Object.assign(window.agent, { importWorkspaceEntries });
		Object.defineProperty(window, 'app', { configurable: true, value: { getPathForFile: () => '/outside/new.md' } });
		moveWorkspaceEntry.mockImplementation(async (path: string, folder: string) => `${folder}/${path}`);
		listWorkspaceFiles.mockResolvedValue([{ type: 'directory', name: 'docs', path: 'docs', children: [file('docs/plan.md')] }, file('a.md')]);
		render(
			<MemoryRouter>
				<WorkspaceSidebar onFileSelect={jest.fn()} onEntryRenamed={jest.fn()} onEntryDeleted={onEntryDeleted} selectedPath="docs/plan.md" />
			</MemoryRouter>
		);
		const inside = await screen.findByRole('button', { name: 'plan.md' });
		const folder = screen.getByText('docs').closest('summary')!;
		const dataTransfer = { types: ['Files', workspacePathDrag], ...dropped };
		fireEvent.dragOver(inside, { dataTransfer });
		expect(folder).toHaveAttribute('data-drop-target');
		fireEvent.drop(inside, { dataTransfer });
		expect(folder).not.toHaveAttribute('data-drop-target');
		await act(async () => undefined);
		expect([...moveWorkspaceEntry.mock.calls, ...importWorkspaceEntries.mock.calls]).toEqual([asked]);
	});
});

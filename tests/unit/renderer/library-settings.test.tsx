import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LibraryPage from '../../../src/renderer/src/pages/library/Page';

const mockTranslate = (key: string): string => key;
const mockNavigate = jest.fn();
const mockSetSessionId = jest.fn();

jest.mock('react-router-dom', () => ({
	...jest.requireActual('react-router-dom'),
	useNavigate: () => mockNavigate,
}));
jest.mock('../../../src/renderer/src/contexts/chat-session', () => ({
	useChatSession: () => ({ setSessionId: mockSetSessionId }),
}));

jest.mock('react-i18next', () => ({
	useTranslation: () => ({ t: mockTranslate }),
}));

const list = jest.fn();
const openRoot = jest.fn();
const add = jest.fn();
const select = jest.fn();
const deleteFile = jest.fn();
const createFolder = jest.fn();
const download = jest.fn();
const move = jest.fn();
const showContextMenu = jest.fn();
const manyFiles = Array.from({ length: 50 }, (_, index) => {
	const name = `file-${String(index).padStart(3, '0')}.png`;
	return {
		name,
		path: `/library/${name}`,
		relativePath: name,
		size: 10,
		modifiedAt: '2026-09-29T10:00:00.000Z',
	};
});

beforeEach(() => {
	jest.clearAllMocks();
	localStorage.clear();
	list.mockResolvedValue([
		{
			name: 'notes.txt',
			path: '/Users/example/.kucedr/library/notes.txt',
			relativePath: 'notes.txt',
			size: 1536,
			modifiedAt: '2026-09-29T10:00:00.000Z',
		},
	]);
	openRoot.mockResolvedValue(undefined);
	add.mockResolvedValue([]);
	select.mockResolvedValue([]);
	deleteFile.mockResolvedValue(undefined);
	createFolder.mockResolvedValue(undefined);
	download.mockResolvedValue(true);
	move.mockResolvedValue(undefined);
	showContextMenu.mockResolvedValue(null);
	Object.defineProperty(window, 'library', {
		configurable: true,
		value: {
			list,
			openRoot,
			add,
			select,
			delete: deleteFile,
			createFolder,
			download,
			move,
		},
	});
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: { getPathForFile: (file: File) => `/tmp/${file.name}` },
	});
	Object.defineProperty(window, 'win', { configurable: true, value: { showContextMenu } });
});

it('shows the view controls and file actions in the header with collections selected by default', async () => {
	render(<LibraryPage />);
	await screen.findByText('notes.txt');

	expect(screen.getByRole('button', { name: 'settings.library.collections' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	expect(document.querySelectorAll('article')).toHaveLength(1);
	expect(screen.queryByRole('button', { name: 'settings.library.edit' })).not.toBeInTheDocument();
	await userEvent.setup().click(screen.getByRole('button', { name: 'settings.library.list' }));
	for (const name of [
		'settings.library.edit',
		'settings.library.collections',
		'settings.library.list',
		'settings.library.createFolder',
		'settings.library.openFolder',
		'settings.library.upload',
	])
		expect(screen.getByRole('button', { name })).toBeInTheDocument();
	expect(screen.getByRole('button', { name: 'settings.library.list' })).toHaveAttribute(
		'aria-pressed',
		'true'
	);
	expect(screen.getByRole('table')).toBeInTheDocument();
	expect(screen.getAllByRole('row')).toHaveLength(2);
	expect(
		screen.queryByRole('columnheader', { name: 'settings.library.path' })
	).not.toBeInTheDocument();
	expect(
		screen.queryByRole('columnheader', { name: 'settings.library.actions' })
	).not.toBeInTheDocument();
	expect(document.querySelectorAll('article')).toHaveLength(0);
	await userEvent.setup().click(screen.getByRole('button', { name: 'settings.library.edit' }));
	const selectAll = screen.getByRole('checkbox', { name: 'settings.library.select' });
	const checkbox = screen.getByRole('checkbox', { name: 'settings.library.selectFile' });
	expect(checkbox).not.toHaveClass('opacity-0');
	await userEvent.setup().click(checkbox);
	expect(checkbox).toHaveAttribute('data-state', 'checked');
	expect(
		screen.getByRole('toolbar', { name: 'settings.library.selectionActions' })
	).toBeInTheDocument();
	expect(selectAll).toHaveAttribute('data-state', 'checked');
	await userEvent.setup().click(selectAll);
	expect(checkbox).toHaveAttribute('data-state', 'unchecked');

	await userEvent
		.setup()
		.click(screen.getByRole('button', { name: 'settings.library.collections' }));
	expect(document.querySelectorAll('article')).toHaveLength(1);
});

it('shows an indeterminate select-all checkbox for a partial table selection', async () => {
	list.mockResolvedValue([manyFiles[0], manyFiles[1]]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('file-000.png');
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.edit' }));
	const checkboxes = await screen.findAllByRole('checkbox');
	await user.click(checkboxes[1]);
	expect(checkboxes[0]).toHaveAttribute('data-state', 'indeterminate');
	await user.click(checkboxes[0]);
	expect(checkboxes[1]).toHaveAttribute('data-state', 'checked');
	expect(checkboxes[2]).toHaveAttribute('data-state', 'checked');
});

it('shows only the opened folder contents and navigates back to the library root', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
		{
			name: 'notes.txt',
			path: '/library/Projects/notes.txt',
			relativePath: 'Projects/notes.txt',
			size: 5,
			modifiedAt: '2026-09-29',
		},
		{
			kind: 'folder',
			name: 'Nested',
			path: '/library/Projects/Nested',
			relativePath: 'Projects/Nested',
			size: 0,
			modifiedAt: '2026-09-29',
		},
		{
			name: 'deep.txt',
			path: '/library/Projects/Nested/deep.txt',
			relativePath: 'Projects/Nested/deep.txt',
			size: 5,
			modifiedAt: '2026-09-29',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	const projects = await screen.findByRole('row', { name: /Projects/ });
	expect(screen.queryByText('notes.txt')).not.toBeInTheDocument();
	await user.click(
		within(projects).getByRole('button', { name: 'settings.library.openFolderNamed' })
	);
	expect(await screen.findByText('notes.txt')).toBeInTheDocument();
	expect(screen.queryByText('deep.txt')).not.toBeInTheDocument();
	await user.click(
		within(screen.getByRole('row', { name: /Nested/ })).getByRole('button', {
			name: 'settings.library.openFolderNamed',
		})
	);
	expect(await screen.findByText('deep.txt')).toBeInTheDocument();
	await user.click(
		within(screen.getByRole('navigation', { name: 'settings.library.folderNavigation' })).getByRole(
			'button',
			{ name: 'library.title' }
		)
	);
	expect(screen.queryByText('deep.txt')).not.toBeInTheDocument();
	expect(screen.getByRole('row', { name: /Projects/ })).toBeInTheDocument();
});

it('moves a file one level up by dropping it on the parent breadcrumb', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
		{
			name: 'notes.txt',
			path: '/library/Projects/notes.txt',
			relativePath: 'Projects/notes.txt',
			size: 5,
			modifiedAt: '2026-09-29',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(await screen.findByRole('button', { name: 'settings.library.openFolderNamed' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	const row = screen.getByRole('row', { name: /notes.txt/ });
	const parent = within(
		screen.getByRole('navigation', { name: 'settings.library.folderNavigation' })
	).getByRole('button', { name: 'library.title' });
	const transferData = new Map<string, string>();
	const dataTransfer = {
		types: ['application/x-kucedr-library-items'],
		files: [],
		setData: (type: string, value: string) => transferData.set(type, value),
		getData: (type: string) => transferData.get(type) ?? '',
		effectAllowed: 'none',
		dropEffect: 'none',
	};
	fireEvent.dragStart(row, { dataTransfer });
	fireEvent.dragOver(parent, { dataTransfer });
	expect(parent).toHaveClass('bg-primary/10');
	fireEvent.drop(parent, { dataTransfer });
	await waitFor(() => expect(move).toHaveBeenCalledWith(['Projects/notes.txt'], ''));
});

it('moves selected files to the parent folder from the selection menu', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
		{
			name: 'notes.txt',
			path: '/library/Projects/notes.txt',
			relativePath: 'Projects/notes.txt',
			size: 5,
			modifiedAt: '2026-09-29',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(await screen.findByRole('button', { name: 'settings.library.openFolderNamed' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.edit' }));
	await user.click(screen.getByRole('checkbox', { name: 'settings.library.selectFile' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.more' }));
	await user.click(screen.getByRole('menuitem', { name: 'settings.library.moveToParent' }));
	await waitFor(() => expect(move).toHaveBeenCalledWith(['Projects/notes.txt'], ''));
});

it('drags selected files onto a folder in the list without uploading them again', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
		manyFiles[0],
		manyFiles[1],
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('Projects');
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.edit' }));
	await user.click(screen.getByRole('checkbox', { name: 'settings.library.select' }));
	const transferData = new Map<string, string>();
	const dataTransfer = {
		types: ['application/x-kucedr-library-items'],
		files: [],
		setData: (type: string, value: string) => transferData.set(type, value),
		getData: (type: string) => transferData.get(type) ?? '',
		effectAllowed: 'none',
		dropEffect: 'none',
	};
	fireEvent.dragStart(screen.getByText('file-000.png').closest('tr')!, { dataTransfer });
	const folderRow = screen.getByText('Projects').closest('tr')!;
	fireEvent.dragOver(folderRow, { dataTransfer });
	expect(folderRow).toHaveAttribute('data-drop-target', 'true');
	fireEvent.drop(folderRow, { dataTransfer });
	await waitFor(() =>
		expect(move).toHaveBeenCalledWith(['file-000.png', 'file-001.png'], 'Projects')
	);
	expect(add).not.toHaveBeenCalled();
});

it('drags one folder into another in the collections view', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
		{
			kind: 'folder',
			name: 'Archive',
			path: '/library/Archive',
			relativePath: 'Archive',
			size: 0,
			modifiedAt: '2026-09-29',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('Projects');
	await user.click(screen.getByRole('button', { name: 'settings.library.collections' }));
	const transferData = new Map<string, string>();
	const dataTransfer = {
		types: ['application/x-kucedr-library-items'],
		files: [],
		setData: (type: string, value: string) => transferData.set(type, value),
		getData: (type: string) => transferData.get(type) ?? '',
		effectAllowed: 'none',
		dropEffect: 'none',
	};
	fireEvent.dragStart(screen.getByRole('article', { name: 'Projects' }), { dataTransfer });
	fireEvent.drop(screen.getByRole('article', { name: 'Archive' }), { dataTransfer });
	await waitFor(() => expect(move).toHaveBeenCalledWith(['Projects'], 'Archive'));
});

it('creates a folder from the icon-only header', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('notes.txt');
	await user.click(screen.getByRole('button', { name: 'settings.library.createFolder' }));
	await user.type(screen.getByRole('textbox', { name: 'settings.library.folderName' }), 'Projects');
	await user.click(
		within(screen.getByRole('dialog')).getByRole('button', {
			name: 'settings.library.createFolder',
		})
	);
	await waitFor(() => expect(createFolder).toHaveBeenCalledWith('Projects', ''));
});

it('creates folders in the open folder', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(await screen.findByRole('button', { name: 'settings.library.openFolderNamed' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.createFolder' }));
	await user.type(screen.getByRole('textbox', { name: 'settings.library.folderName' }), 'Notes');
	await user.click(
		within(screen.getByRole('dialog')).getByRole('button', {
			name: 'settings.library.createFolder',
		})
	);
	await waitFor(() => expect(createFolder).toHaveBeenCalledWith('Notes', 'Projects'));
});

it('shows selection actions and downloads or deletes selected files', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('notes.txt');
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.edit' }));
	await user.click(screen.getByRole('checkbox', { name: 'settings.library.selectFile' }));
	const toolbar = screen.getByRole('toolbar', { name: 'settings.library.selectionActions' });
	await user.click(within(toolbar).getByRole('button', { name: 'settings.library.download' }));
	await waitFor(() => expect(download).toHaveBeenCalledWith(['notes.txt']));
	await user.click(
		within(toolbar).getByRole('button', { name: 'settings.library.deleteSelected' })
	);
	await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.delete' }));
	await waitFor(() => expect(deleteFile).toHaveBeenCalledWith('notes.txt'));
	expect(
		screen.queryByRole('toolbar', { name: 'settings.library.selectionActions' })
	).not.toBeInTheDocument();
});

it('starts a new chat with the selected file attached', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('notes.txt');
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.edit' }));
	await user.click(screen.getByRole('checkbox', { name: 'settings.library.selectFile' }));
	await user.click(screen.getByRole('button', { name: 'settings.library.startChat' }));
	expect(mockSetSessionId).toHaveBeenCalledWith(expect.any(String));
	expect(mockNavigate).toHaveBeenCalledWith('/home');
	const drafts = JSON.parse(localStorage.getItem('kucedr-prompt-attachments')!);
	expect(drafts[mockSetSessionId.mock.calls[0][0]]).toEqual([
		expect.objectContaining({
			name: 'notes.txt',
			path: '/Users/example/.kucedr/library/notes.txt',
		}),
	]);
});

it('shows square visual tiles with the file name over the preview and no size or actions', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(screen.getByRole('button', { name: 'settings.library.collections' }));
	const tile = await screen.findByRole('article', { name: 'notes.txt' });
	expect(tile).not.toHaveClass('border');
	const cover = within(tile).getByRole('button', { name: 'notes.txt' });
	expect(cover).toHaveClass('aspect-square');
	expect(within(cover).getByText('notes.txt')).toBeInTheDocument();
	expect(screen.queryByText('1.5 KB')).not.toBeInTheDocument();
	expect(screen.queryByRole('button', { name: 'settings.library.delete' })).not.toBeInTheDocument();
});

it('deletes a folder through the list context menu after warning about its contents', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
		{
			name: 'notes.txt',
			path: '/library/Projects/notes.txt',
			relativePath: 'Projects/notes.txt',
			size: 5,
			modifiedAt: '2026-09-29',
		},
	]);
	render(<LibraryPage />);
	await userEvent.setup().click(screen.getByRole('button', { name: 'settings.library.list' }));
	const row = await screen.findByRole('row', { name: /Projects/ });
	showContextMenu.mockResolvedValueOnce('delete');
	fireEvent.contextMenu(row);
	const dialog = await screen.findByRole('dialog');
	expect(within(dialog).getByText('settings.library.confirmDeleteFolder')).toBeInTheDocument();
	fireEvent.click(within(dialog).getByRole('button', { name: 'common.delete' }));
	await waitFor(() => expect(deleteFile).toHaveBeenCalledWith('Projects'));
	expect(showContextMenu).toHaveBeenCalledWith(
		expect.arrayContaining([expect.objectContaining({ id: 'delete' })])
	);
	expect(screen.queryByRole('row', { name: /Projects/ })).not.toBeInTheDocument();
});

it('deletes a folder through its collection tile context menu', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
	]);
	showContextMenu.mockResolvedValueOnce('delete');
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(screen.getByRole('button', { name: 'settings.library.collections' }));
	fireEvent.contextMenu(await screen.findByRole('article', { name: 'Projects' }));
	await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.delete' }));
	await waitFor(() => expect(deleteFile).toHaveBeenCalledWith('Projects'));
});

it('keeps the file when deletion is cancelled', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(screen.getByRole('button', { name: 'settings.library.collections' }));

	showContextMenu.mockResolvedValueOnce('delete');
	fireEvent.contextMenu(await screen.findByRole('article', { name: 'notes.txt' }));
	await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.cancel' }));

	expect(deleteFile).not.toHaveBeenCalled();
	expect(screen.getByRole('article', { name: 'notes.txt' })).toBeInTheDocument();
});

describe('work that stops part way', () => {
	const user = userEvent.setup();
	const remove = async (): Promise<void> => user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.delete' }));
	const dropZone = (): HTMLElement => screen.getByRole('region', { name: 'settings.library.dropZone' });

	it.each([
		['an upload', 'uploadError', async () => {
			select.mockRejectedValue(new Error('EACCES'));
			await user.click(screen.getByRole('button', { name: 'settings.library.upload' }));
		}],
		['a drop', 'uploadError', async () => {
			add.mockRejectedValue(new Error('EACCES'));
			fireEvent.drop(dropZone(), { dataTransfer: { types: ['Files'], files: [new File(['draft'], 'draft.md')] } });
		}],
		['deleting one item', 'deleteError', async () => {
			deleteFile.mockRejectedValue(new Error('EACCES'));
			showContextMenu.mockResolvedValue('delete');
			fireEvent.contextMenu(screen.getByRole('article', { name: 'file-000.png' }));
			await remove();
		}],
		['deleting several files', 'deleteError', async () => {
			deleteFile.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('EACCES'));
			await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
			await user.click(screen.getByRole('button', { name: 'settings.library.edit' }));
			await user.click(screen.getByRole('checkbox', { name: 'settings.library.select' }));
			await user.click(screen.getByRole('button', { name: 'settings.library.deleteSelected' }));
			await remove();
		}],
	])('shows what %s left, and the error', async (_work, error, start) => {
		list.mockResolvedValueOnce([manyFiles[0], manyFiles[1]]).mockResolvedValue([manyFiles[1], manyFiles[2]]);
		render(<LibraryPage />);
		await screen.findByText('file-000.png');
		await start();
		expect(await screen.findByText('file-002.png')).toBeInTheDocument();
		expect(screen.queryByText('file-000.png')).not.toBeInTheDocument();
		expect(await screen.findByText(`settings.library.${error}`)).toBeInTheDocument();
	});
});

it('uploads selected files and reloads the list', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);

	await screen.findByText('notes.txt');
	await user.click(screen.getByRole('button', { name: 'settings.library.upload' }));

	await waitFor(() => expect(select).toHaveBeenCalledTimes(1));
	expect(list).toHaveBeenCalledTimes(2);
	expect(
		screen.queryByRole('button', { name: 'settings.library.refresh' })
	).not.toBeInTheDocument();
});

it('uploads dropped files and reloads the list', async () => {
	render(<LibraryPage />);
	await screen.findByText('notes.txt');
	const dropTarget = screen.getByRole('region', { name: 'settings.library.dropZone' });
	const file = new File(['draft'], 'draft.md', { type: 'text/markdown' });

	fireEvent.drop(dropTarget, { dataTransfer: { types: ['Files'], files: [file] } });

	await waitFor(() => expect(add).toHaveBeenCalledWith(['/tmp/draft.md'], ''));
	expect(list).toHaveBeenCalledTimes(2);
});

it('uploads files dropped on the breadcrumb into the open folder', async () => {
	list.mockResolvedValue([
		{
			kind: 'folder',
			name: 'Projects',
			path: '/library/Projects',
			relativePath: 'Projects',
			size: 0,
			modifiedAt: '2026-09-29',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(await screen.findByRole('button', { name: 'settings.library.openFolderNamed' }));
	const breadcrumb = within(
		screen.getByRole('navigation', { name: 'settings.library.folderNavigation' })
	).getByRole('button', { name: 'library.title' });
	const file = new File(['draft'], 'draft.md', { type: 'text/markdown' });
	fireEvent.dragEnter(breadcrumb, { dataTransfer: { types: ['Files'], files: [file] } });
	expect(screen.getByText('settings.library.drop')).toBeInTheDocument();
	fireEvent.drop(breadcrumb, { dataTransfer: { types: ['Files'], files: [file] } });
	await waitFor(() => expect(add).toHaveBeenCalledWith(['/tmp/draft.md'], 'Projects'));
	expect(screen.queryByText('settings.library.drop')).not.toBeInTheDocument();
});

it('loads library files and opens the library folder', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);

	expect(await screen.findByText('notes.txt')).toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	expect(screen.getByRole('columnheader', { name: 'settings.library.name' })).toBeInTheDocument();
	expect(screen.getByText('1.5 KB')).toBeInTheDocument();
	expect(screen.queryByText('settings.library.files')).not.toBeInTheDocument();
	expect(screen.queryByText('/Users/example/.kucedr/library')).not.toBeInTheDocument();

	await user.click(screen.getByRole('button', { name: 'settings.library.openFolder' }));
	await waitFor(() => expect(openRoot).toHaveBeenCalledTimes(1));
});

it('shows an empty state when the library has no files', async () => {
	list.mockResolvedValue([]);
	render(<LibraryPage />);

	expect(await screen.findByText('library.empty')).toBeInTheDocument();
});

it('shows media previews in both library views', async () => {
	list.mockResolvedValue([
		{
			name: 'photo.png',
			path: '/library/photo.png',
			relativePath: 'photo.png',
			size: 10,
			modifiedAt: '2026-09-29T10:00:00.000Z',
		},
		{
			name: 'song.mp3',
			path: '/library/song.mp3',
			relativePath: 'song.mp3',
			size: 10,
			modifiedAt: '2026-09-29T10:00:00.000Z',
		},
		{
			name: 'movie.mp4',
			path: '/library/movie.mp4',
			relativePath: 'movie.mp4',
			size: 10,
			modifiedAt: '2026-09-29T10:00:00.000Z',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(screen.getByRole('button', { name: 'settings.library.collections' }));

	expect(await screen.findByRole('img', { name: 'photo.png' })).toHaveAttribute(
		'src',
		'local-resource://file/library/photo.png'
	);
	expect(screen.getByRole('img', { name: 'photo.png' })).toHaveClass('size-full', 'object-cover');
	expect(screen.getByRole('img', { name: 'photo.png' })).not.toHaveClass('border');
	expect(
		screen.getByRole('article', { name: 'movie.mp4' }).querySelector('.kucedr-icon-play')
	).toBeInTheDocument();
	expect(
		screen.getByRole('article', { name: 'movie.mp4' }).querySelector('.kucedr-icon-video')
	).toBeInTheDocument();
	expect(
		screen.getByRole('article', { name: 'song.mp3' }).querySelector('.kucedr-icon-volume-2')
	).toBeInTheDocument();
	expect(
		screen.queryByRole('button', { name: 'settings.library.previewFile' })
	).not.toBeInTheDocument();
	showContextMenu.mockResolvedValueOnce('preview');
	fireEvent.contextMenu(screen.getByRole('article', { name: 'photo.png' }));
	expect(
		await within(await screen.findByRole('dialog')).findByRole('img', { name: 'photo.png' })
	).toBeInTheDocument();
	await waitFor(() => expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement));
	// The focused icon button shows its tooltip, which the first Escape closes; the second closes the preview.
	await user.keyboard('{Escape}');
	expect(screen.getByRole('dialog')).toBeInTheDocument();
	await user.keyboard('{Escape}');
	await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	expect(screen.getByRole('img', { name: 'photo.png' })).toHaveClass('size-8', 'object-cover');
	expect(
		screen.getByText('movie.mp4').closest('tr')!.querySelector('.kucedr-icon-video')
	).toBeInTheDocument();
	showContextMenu.mockResolvedValueOnce('preview');
	fireEvent.contextMenu(screen.getByText('song.mp3').closest('tr')!);
	await screen.findByRole('dialog');
	expect(within(screen.getByRole('dialog')).getByLabelText('song.mp3').querySelector('audio')).toBeInTheDocument();
	fireEvent.keyDown(within(screen.getByRole('dialog')).getByLabelText('song.mp3'), {
		key: 'ArrowRight',
	});
	expect(within(screen.getByRole('dialog')).getByLabelText('song.mp3')).toBeInTheDocument();
	await user.keyboard('{Escape}');
	showContextMenu.mockResolvedValueOnce('preview');
	fireEvent.contextMenu(screen.getByText('movie.mp4').closest('tr')!);
	await screen.findByRole('dialog');
	expect(within(screen.getByRole('dialog')).getByLabelText('movie.mp4').tagName).toBe('VIDEO');
	expect(within(screen.getByRole('dialog')).getByLabelText('movie.mp4')).toHaveAttribute(
		'controls'
	);
});

it('opens the native file context menu and handles preview and delete', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(screen.getByRole('button', { name: 'settings.library.collections' }));
	const card = await screen.findByRole('article', { name: 'notes.txt' });
	showContextMenu.mockResolvedValueOnce('preview').mockResolvedValueOnce('delete');
	fireEvent.contextMenu(card);
	await screen.findByRole('dialog');
	expect(showContextMenu).toHaveBeenCalledWith(
		expect.arrayContaining([
			expect.objectContaining({ id: 'preview' }),
			expect.objectContaining({ id: 'delete' }),
		])
	);
	await user.keyboard('{Escape}');
	await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
	fireEvent.contextMenu(card);
	await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'common.delete' }));
	await waitFor(() => expect(deleteFile).toHaveBeenCalledWith('notes.txt'));
});

it('opens the native context menu from a list row', async () => {
	const user = userEvent.setup();
	render(<LibraryPage />);
	await user.click(await screen.findByRole('button', { name: 'settings.library.list' }));
	fireEvent.contextMenu(screen.getByText('notes.txt').closest('tr')!);
	await waitFor(() => expect(showContextMenu).toHaveBeenCalledTimes(1));
});

it('sorts table columns in both directions', async () => {
	list.mockResolvedValue([
		{
			...manyFiles[0],
			name: 'charlie.png',
			relativePath: 'charlie.png',
			size: 20,
			modifiedAt: '2026-09-29T10:00:00.000Z',
		},
		{
			...manyFiles[1],
			name: 'alpha.png',
			relativePath: 'alpha.png',
			size: 30,
			modifiedAt: '2026-09-27T10:00:00.000Z',
		},
		{
			...manyFiles[2],
			name: 'bravo.png',
			relativePath: 'bravo.png',
			size: 10,
			modifiedAt: '2026-09-28T10:00:00.000Z',
		},
	]);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('alpha.png');
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));

	const names = () =>
		screen
			.getAllByRole('row')
			.slice(1)
			.map((row) => row.querySelectorAll('td')[0]?.textContent);
	expect(names()).toEqual(['alpha.png', 'bravo.png', 'charlie.png']);
	const sizeHeader = screen.getByRole('columnheader', { name: 'settings.library.size' });
	await user.click(within(sizeHeader).getByRole('button'));
	expect(sizeHeader).toHaveAttribute('aria-sort', 'ascending');
	expect(names()).toEqual(['bravo.png', 'charlie.png', 'alpha.png']);
	await user.click(within(sizeHeader).getByRole('button'));
	expect(sizeHeader).toHaveAttribute('aria-sort', 'descending');
	expect(names()).toEqual(['alpha.png', 'charlie.png', 'bravo.png']);
	await user.click(screen.getByRole('button', { name: 'settings.library.modified' }));
	expect(names()).toEqual(['alpha.png', 'bravo.png', 'charlie.png']);
});

it('navigates the preview with buttons and arrow keys without wrapping', async () => {
	list.mockResolvedValue(
		['first.png', 'second.png', 'third.png'].map((name) => ({
			name,
			path: `/library/${name}`,
			relativePath: name,
			size: 10,
			modifiedAt: '2026-09-29T10:00:00.000Z',
		}))
	);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findByText('first.png');
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	showContextMenu.mockResolvedValueOnce('preview');
	fireEvent.contextMenu(screen.getByText('first.png').closest('tr')!);
	await screen.findByRole('dialog');
	const dialog = screen.getByRole('dialog');
	expect(within(dialog).getByText('1 / 3')).toBeInTheDocument();
	expect(within(dialog).getByRole('button', { name: 'settings.library.previous' })).toBeDisabled();
	await user.click(within(dialog).getByRole('button', { name: 'settings.library.next' }));
	expect(within(dialog).getByRole('img', { name: 'second.png' })).toBeInTheDocument();
	fireEvent.keyDown(dialog, { key: 'ArrowRight' });
	expect(within(dialog).getByRole('img', { name: 'third.png' })).toBeInTheDocument();
	expect(within(dialog).getByRole('button', { name: 'settings.library.next' })).toBeDisabled();
	fireEvent.keyDown(dialog, { key: 'ArrowRight' });
	expect(within(dialog).getByText('3 / 3')).toBeInTheDocument();
	fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
	expect(within(dialog).getByRole('img', { name: 'second.png' })).toBeInTheDocument();
});

it('limits both views to 48 files and loads the next batch on demand', async () => {
	list.mockResolvedValue(manyFiles);
	const user = userEvent.setup();
	render(<LibraryPage />);
	await screen.findAllByText('file-000.png');
	expect(document.querySelectorAll('article')).toHaveLength(48);
	expect(screen.queryByText('file-048.png')).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'settings.library.list' }));
	expect(screen.getAllByRole('row')).toHaveLength(49);
	await user.click(screen.getByRole('button', { name: 'settings.library.loadMore' }));
	expect(await screen.findAllByText('file-049.png')).toHaveLength(1);
	expect(screen.getAllByRole('row')).toHaveLength(51);
	expect(
		screen.queryByRole('button', { name: 'settings.library.loadMore' })
	).not.toBeInTheDocument();
});

it('loads the next batch when the end of the visible files enters the viewport', async () => {
	list.mockResolvedValue(manyFiles);
	const originalObserver = globalThis.IntersectionObserver;
	let notifyIntersection: IntersectionObserverCallback | undefined;
	const observe = jest.fn();
	const disconnect = jest.fn();
	globalThis.IntersectionObserver = class {
		constructor(callback: IntersectionObserverCallback) {
			notifyIntersection = callback;
		}
		observe = observe;
		disconnect = disconnect;
	} as unknown as typeof IntersectionObserver;
	try {
		const { unmount } = render(<LibraryPage />);
		await screen.findAllByText('file-000.png');
		expect(document.querySelectorAll('article')).toHaveLength(48);
		expect(observe).toHaveBeenCalledTimes(1);
		act(() =>
			notifyIntersection?.(
				[{ isIntersecting: true } as IntersectionObserverEntry],
				{} as IntersectionObserver
			)
		);
		await waitFor(() => expect(document.querySelectorAll('article')).toHaveLength(50));
		expect(disconnect).toHaveBeenCalled();
		unmount();
	} finally {
		globalThis.IntersectionObserver = originalObserver;
	}
});

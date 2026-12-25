import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import WorkspacePage from '../../../src/renderer/src/pages/workspace/Page';
import { WorkspaceViewer } from '../../../src/renderer/src/pages/workspace/Viewer';

jest.mock('react-i18next', () => {
	const t = (key: string, fallback?: string | { name?: string }): string => {
		if (typeof fallback === 'string') return fallback;
		return fallback?.name ? `${key} ${fallback.name}` : key;
	};
	return { useTranslation: () => ({ t }) };
});

jest.mock('react-markdown', () => ({ defaultUrlTransform: (url: string) => url }));
jest.mock('@/components/prompt-kit/markdown', () => ({ Markdown: () => null }));
jest.mock('@/pages/home/components/markdown', () => ({ markdownComponents: {} }));

jest.mock('../../../src/renderer/src/components/app/SidebarFooter', () => ({
	AppSidebarFooter: () => <div data-slot="sidebar-footer" />,
}));

jest.mock('../../../src/renderer/src/components/app/base/page', () => ({
	PageContainer: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
	Split: ({ sidebar, children }: { sidebar: React.ReactNode; children: React.ReactNode }) => <div>{sidebar}{children}</div>,
}));

jest.mock('../../../src/renderer/src/pages/workspace/Breadcrumb', () => ({
	WorkspaceBreadcrumb: () => null,
}));

jest.mock('../../../src/renderer/src/pages/workspace/Actions', () => ({
	WorkspaceViewActions: () => null,
}));

jest.mock('../../../src/renderer/src/pages/workspace/Editor', () => ({
	CodeMirrorEditor: ({ value, onChange, onSave }: { value: string; onChange: (value: string) => void; onSave: () => void }) => (
		<>
			<textarea aria-label="Editor" value={value} onChange={(event) => onChange(event.target.value)} />
			<button type="button" onClick={() => onSave()}>Save now</button>
		</>
	),
}));

const readWorkspaceFile = jest.fn();
const writeWorkspaceFile = jest.fn();
const listWorkspaceFiles = jest.fn();
const renameWorkspaceEntry = jest.fn();
const showContextMenu = jest.fn();
const reader = { theme: 'system', font: 'system', headingFont: 'body', size: 13 } as const;
const notes = { type: 'file', name: 'notes.txt', path: 'notes.txt' } as const;

beforeEach(() => {
	jest.resetAllMocks();
	localStorage.clear();
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			readWorkspaceFile,
			writeWorkspaceFile,
			listWorkspaceFiles,
			renameWorkspaceEntry,
			onWorkspaceChanged: () => () => undefined,
		},
	});
	Object.defineProperty(window, 'app', {
		configurable: true,
		value: {
			onShortcut: () => () => undefined,
			getWorkspaceWideContent: () => Promise.resolve(false),
			getWorkspaceReader: () => Promise.resolve(reader),
		},
	});
	Object.defineProperty(window, 'win', {
		configurable: true,
		value: { showContextMenu },
	});
	readWorkspaceFile.mockResolvedValue('before');
});

function renderViewer(): { current: (() => Promise<void>) | null } {
	const flush: { current: (() => Promise<void>) | null } = { current: null };
	render(<WorkspaceViewer ref={flush} file={notes} onFileSelect={jest.fn()} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);
	return flush;
}

it('keeps a failed edit, fails the flush and saves it on retry without another edit', async () => {
	const flush = renderViewer();
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	writeWorkspaceFile.mockRejectedValue(new Error('disk full'));

	fireEvent.change(editor, { target: { value: 'edited' } });
	fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
	expect(await screen.findByRole('alert')).toHaveTextContent('disk full');
	expect(editor).toHaveValue('edited');

	await act(async () => {
		await expect(flush.current?.()).rejects.toThrow('Unable to save file.');
	});
	expect(writeWorkspaceFile).toHaveBeenCalledTimes(2);

	writeWorkspaceFile.mockResolvedValue(undefined);
	fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
	await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
	expect(writeWorkspaceFile).toHaveBeenCalledTimes(3);
	expect(writeWorkspaceFile).toHaveBeenLastCalledWith('notes.txt', 'edited', 'default');

	await act(async () => {
		await expect(flush.current?.()).resolves.toBeUndefined();
	});
	expect(writeWorkspaceFile).toHaveBeenCalledTimes(3);
});

it('does not treat newer edits as saved when an older write finishes late', async () => {
	const flush = renderViewer();
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	let finishFirst: () => void = () => undefined;
	writeWorkspaceFile.mockReturnValueOnce(new Promise<void>((resolve) => { finishFirst = resolve; })).mockResolvedValue(undefined);

	fireEvent.change(editor, { target: { value: 'one' } });
	fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
	await waitFor(() => expect(writeWorkspaceFile).toHaveBeenCalledWith('notes.txt', 'one', 'default'));
	fireEvent.change(editor, { target: { value: 'two' } });
	readWorkspaceFile.mockResolvedValue('one');
	await act(async () => { finishFirst(); });

	await act(async () => {
		await expect(flush.current?.()).resolves.toBeUndefined();
	});
	expect(writeWorkspaceFile).toHaveBeenCalledTimes(2);
	expect(writeWorkspaceFile).toHaveBeenLastCalledWith('notes.txt', 'two', 'default');
});

it('does not rename or switch away from a file whose save failed', async () => {
	const user = userEvent.setup();
	listWorkspaceFiles.mockResolvedValue([notes, { type: 'file', name: 'other.txt', path: 'other.txt' }]);
	showContextMenu.mockResolvedValue('rename');
	renameWorkspaceEntry.mockResolvedValue('renamed.txt');
	writeWorkspaceFile.mockRejectedValue(new Error('disk full'));
	render(<MemoryRouter initialEntries={['/workspace?file=notes.txt']}><WorkspacePage /></MemoryRouter>);
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	fireEvent.change(editor, { target: { value: 'edited' } });

	await user.click(await screen.findByRole('button', { name: 'other.txt' }));
	expect(await screen.findByText('disk full')).toBeInTheDocument();
	expect(screen.getByRole('textbox', { name: 'Editor' })).toHaveValue('edited');
	expect(readWorkspaceFile).not.toHaveBeenCalledWith('other.txt', 'default');

	fireEvent.contextMenu(screen.getByRole('button', { name: 'notes.txt' }));
	const name = await screen.findByRole('textbox', { name: 'Name' });
	await user.clear(name);
	await user.type(name, 'renamed.txt');
	await user.keyboard('{Enter}');
	expect(await screen.findByText('Unable to save file.')).toBeInTheDocument();
	expect(renameWorkspaceEntry).not.toHaveBeenCalled();
	expect(screen.getByRole('textbox', { name: 'Editor' })).toHaveValue('edited');

	writeWorkspaceFile.mockResolvedValue(undefined);
	await user.keyboard('{Escape}');
	await user.click(screen.getByRole('button', { name: 'other.txt' }));
	await waitFor(() => expect(readWorkspaceFile).toHaveBeenCalledWith('other.txt', 'default'));
	expect(writeWorkspaceFile).toHaveBeenLastCalledWith('notes.txt', 'edited', 'default');
});

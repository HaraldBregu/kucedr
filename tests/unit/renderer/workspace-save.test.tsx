import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { APP_EVENTS } from '../../../src/renderer/src/lib/events';
import WorkspacePage from '../../../src/renderer/src/pages/workspace/Page';
import { WorkspaceViewer } from '../../../src/renderer/src/pages/workspace/Viewer';
import { flush } from './flush';

jest.mock('react-i18next', () => {
	const t = (key: string, fallback?: string | { name?: string }): string => {
		if (typeof fallback === 'string') return fallback;
		return fallback?.name ? `${key} ${fallback.name}` : key;
	};
	return { useTranslation: () => ({ t }) };
});

jest.mock('react-markdown', () => ({ defaultUrlTransform: (url: string) => url }));
jest.mock('@/components/prompt-kit/markdown', () => ({ Markdown: () => <><a href="https://a.example/">Page</a><a href="plan.md">Plan</a></> }));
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

jest.mock('../../../src/renderer/src/pages/home/browser/Pane', () => ({
	BrowserPane: ({ tabs, onClose }: { tabs: { url: string }[]; onClose: () => void }) => (
		<div role="region" aria-label="Browser">
			{tabs.map(({ url }) => url).join(' ')}
			<button type="button" onClick={onClose}>Hide browser</button>
		</div>
	),
}));

const browserCommand = jest.fn();
let browserChanged: (state: object) => void;
const readWorkspaceFile = jest.fn();
const writeWorkspaceFile = jest.fn();
const leaveWorkspaceFile = jest.fn();
const listWorkspaceFiles = jest.fn();
const renameWorkspaceEntry = jest.fn();
const showContextMenu = jest.fn();
const reader = { theme: 'system', font: 'system', headingFont: 'body', size: 13 } as const;
const notes = { type: 'file', name: 'notes.txt', path: 'notes.txt' } as const;

beforeEach(() => {
	jest.resetAllMocks();
	localStorage.clear();
	sessionStorage.clear();
	window.location.hash = '';
	browserCommand.mockResolvedValue(undefined);
	Object.defineProperty(window, 'browserPane', {
		configurable: true,
		value: {
			onChanged: (listener: typeof browserChanged) => {
				browserChanged = listener;
				return () => undefined;
			},
			state: async () => ({ tabs: [], acting: [], downloads: [], reopen: false }),
			command: browserCommand,
		},
	});
	Object.defineProperty(window, 'agent', {
		configurable: true,
		value: {
			readWorkspaceFile,
			writeWorkspaceFile,
			leaveWorkspaceFile,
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
	writeWorkspaceFile.mockResolvedValue(undefined);
	leaveWorkspaceFile.mockReturnValue(true);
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

it('shows the version of another program instead of writing over it', async () => {
	const flush = renderViewer();
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	readWorkspaceFile.mockResolvedValue('written by another program');
	fireEvent.change(editor, { target: { value: 'edited' } });

	await act(async () => {
		await expect(flush.current?.()).rejects.toThrow('Another program changed this file while you were typing.');
	});

	expect(writeWorkspaceFile).not.toHaveBeenCalled();
	expect(await screen.findByRole('textbox', { name: 'Editor' })).toHaveValue('written by another program');
	expect(screen.getByRole('alert')).toHaveTextContent('your last edit was not saved');
});

it('keeps the Windows line ends of a file', async () => {
	readWorkspaceFile.mockResolvedValue('one\r\ntwo');
	const flush = renderViewer();
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	fireEvent.change(editor, { target: { value: 'one\ntwo\nthree' } });

	await act(async () => {
		await flush.current?.();
	});

	expect(writeWorkspaceFile).toHaveBeenCalledWith('notes.txt', 'one\r\ntwo\r\nthree', 'default');
});

it('saves the last edit when the file is left, and tells about it later when that failed', async () => {
	const notify = jest.fn().mockResolvedValue(undefined);
	Object.assign(window.app, { notify });
	writeWorkspaceFile.mockRejectedValue(new Error('disk full'));
	const view = <WorkspaceViewer file={notes} onFileSelect={jest.fn()} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />;
	const { unmount } = render(view);
	fireEvent.change(await screen.findByRole('textbox', { name: 'Editor' }), { target: { value: 'edited' } });
	unmount();

	await flush();
	expect(notify).toHaveBeenCalledTimes(1);
	expect(writeWorkspaceFile).toHaveBeenCalledWith('notes.txt', 'edited', 'default');
	render(view);
	expect(await screen.findByRole('alert')).toHaveTextContent('disk full');
});

it('saves what was typed last when the window reloads or closes, and says when that failed', async () => {
	const notify = jest.fn().mockResolvedValue(undefined);
	Object.assign(window.app, { notify });
	readWorkspaceFile.mockResolvedValue('one\r\ntwo');
	renderViewer();
	fireEvent(window, new Event('beforeunload'));
	expect(leaveWorkspaceFile).not.toHaveBeenCalled();
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	fireEvent.change(editor, { target: { value: 'one\ntwo\nthree' } });
	fireEvent(window, new Event('beforeunload'));
	expect(leaveWorkspaceFile).toHaveBeenCalledWith('notes.txt', 'one\r\ntwo\r\nthree', 'one\r\ntwo', 'default');
	expect(notify).not.toHaveBeenCalled();

	leaveWorkspaceFile.mockReturnValue(false);
	readWorkspaceFile.mockResolvedValue('one\r\ntwo\r\nthree');
	fireEvent.change(editor, { target: { value: 'four' } });
	fireEvent(window, new Event('beforeunload'));
	expect(notify).toHaveBeenCalledTimes(1);
	fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
	await waitFor(() => expect(writeWorkspaceFile).toHaveBeenCalledWith('notes.txt', 'four', 'default'));
});

it('saves by itself soon after the last key', async () => {
	renderViewer();
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	fireEvent.change(editor, { target: { value: 'edi' } });
	fireEvent.change(editor, { target: { value: 'edited' } });
	await waitFor(() => expect(writeWorkspaceFile).toHaveBeenCalled(), { timeout: 3000 });
	expect(writeWorkspaceFile.mock.calls).toEqual([['notes.txt', 'edited', 'default']]);
	expect(readWorkspaceFile).toHaveBeenLastCalledWith('notes.txt', 'default');
});

it('shows a document the Text view would damage for reading only, and edits it in Raw', async () => {
	const user = userEvent.setup();
	readWorkspaceFile.mockResolvedValue('---\ntitle: Note\n---\n\nText');
	render(<WorkspaceViewer file={{ type: 'file', name: 'day.md', path: 'day.md' }} onFileSelect={jest.fn()} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);

	expect(await screen.findByText(/Edit it in Raw\./)).toBeInTheDocument();
	expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
	await user.click(screen.getByRole('button', { name: 'Raw' }));
	expect(await screen.findByRole('textbox', { name: 'Editor' })).toHaveValue('---\ntitle: Note\n---\n\nText');
	expect(screen.queryByText(/Edit it in Raw\./)).not.toBeInTheDocument();
});

it('says why a file cannot be opened', async () => {
	readWorkspaceFile.mockRejectedValue(new Error('Files over 10 MB cannot be opened.'));
	renderViewer();
	expect(await screen.findByRole('alert')).toHaveTextContent('Files over 10 MB cannot be opened.');
	expect(screen.queryByRole('textbox', { name: 'Editor' })).not.toBeInTheDocument();
});

it('shows what another program wrote to the open file, but never over an edit that is not saved yet', async () => {
	let changed: (event: { type: string; path: string }) => void = () => undefined;
	Object.assign(window.agent, { onWorkspaceChanged: (callback: typeof changed) => ((changed = callback), () => undefined) });
	renderViewer();
	const editor = await screen.findByRole('textbox', { name: 'Editor' });
	readWorkspaceFile.mockResolvedValue('from an agent');
	await act(async () => changed({ type: 'change', path: 'other.txt' }));
	expect(editor).toHaveValue('before');
	await act(async () => changed({ type: 'change', path: 'notes.txt' }));
	expect(screen.getByRole('textbox', { name: 'Editor' })).toHaveValue('from an agent');

	fireEvent.change(screen.getByRole('textbox', { name: 'Editor' }), { target: { value: 'typed' } });
	readWorkspaceFile.mockResolvedValue('again from an agent');
	await act(async () => changed({ type: 'change', path: 'notes.txt' }));
	expect(screen.getByRole('textbox', { name: 'Editor' })).toHaveValue('typed');
	fireEvent.click(screen.getByRole('button', { name: 'Save now' }));
	expect(await screen.findByRole('alert')).toHaveTextContent('Another program changed this file');
	expect(writeWorkspaceFile).not.toHaveBeenCalled();
});

it('opens a web link in the browser of the app and any other as the file it names', async () => {
	readWorkspaceFile.mockResolvedValue('---\ntitle: Notes\n---\n[Page](https://a.example/) [Plan](plan.md)');
	const onFileSelect = jest.fn();
	const opened = jest.fn((event: Event) => event.preventDefault());
	window.addEventListener(APP_EVENTS.openLink, opened);
	render(<WorkspaceViewer file={{ type: 'file', name: 'notes.md', path: 'docs/notes.md' }} onFileSelect={onFileSelect} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);
	fireEvent.click(await screen.findByText('Page'));
	fireEvent.click(screen.getByText('Plan'));
	window.removeEventListener(APP_EVENTS.openLink, opened);
	expect(opened.mock.calls.map(([event]) => (event as CustomEvent<string>).detail)).toEqual(['https://a.example/']);
	expect(onFileSelect.mock.calls).toEqual([[{ type: 'file', name: 'plan.md', path: 'docs/plan.md' }]]);
});

it('shows a picture whose name and folder have a percent sign', () => {
	render(<WorkspaceViewer file={{ type: 'file', name: 'a%20b.png', path: '100% done/a%20b.png' }} onFileSelect={jest.fn()} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);
	expect(screen.getByRole('img', { name: 'a%20b.png' })).toHaveAttribute('src', expect.stringMatching(/^local-resource:\/\/agent\/100%25%20done\/a%2520b\.png\?revision=\d+$/));
});

it('opens a file that is linked from a folder with a percent sign', async () => {
	readWorkspaceFile.mockResolvedValue('---\ntitle: Notes\n---\n[Page](https://a.example/) [Plan](plan.md)');
	const onFileSelect = jest.fn();
	render(<WorkspaceViewer file={{ type: 'file', name: 'notes.md', path: '100% done/notes.md' }} onFileSelect={onFileSelect} wide={false} onWideChange={jest.fn()} reader={reader} onReaderChange={jest.fn()} />);
	fireEvent.click(await screen.findByText('Plan'));
	expect(onFileSelect.mock.calls).toEqual([[{ type: 'file', name: 'plan.md', path: '100% done/plan.md' }]]);
});

it('opens a link of the file in a browser beside it, and keeps it out of the chat', async () => {
	window.location.hash = '#/workspace?file=notes.txt';
	listWorkspaceFiles.mockResolvedValue([notes]);
	Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1400 });
	render(<MemoryRouter initialEntries={['/workspace?file=notes.txt']}><WorkspacePage /></MemoryRouter>);
	await screen.findByRole('textbox', { name: 'Editor' });
	expect(screen.queryByRole('region', { name: 'Browser' })).not.toBeInTheDocument();

	const link = new CustomEvent(APP_EVENTS.showBrowser, { detail: 'https://a.example/', cancelable: true });
	await act(async () => void window.dispatchEvent(link));
	expect(link.defaultPrevented).toBe(true);
	await waitFor(() => expect(browserCommand).toHaveBeenCalledWith(expect.objectContaining({ command: 'new', url: 'https://a.example/' })));
	expect(sessionStorage.getItem('home-browser-hidden')).toBe('true');

	act(() => browserChanged({ tabs: [{ url: 'https://a.example/' }], acting: [], downloads: [], reopen: false }));
	expect(await screen.findByRole('region', { name: 'Browser' })).toHaveTextContent('https://a.example/');
	expect(screen.getByRole('textbox', { name: 'Editor' })).toBeInTheDocument();
	fireEvent.click(screen.getByRole('button', { name: 'Hide browser' }));
	expect(screen.queryByRole('region', { name: 'Browser' })).not.toBeInTheDocument();
});

it('leaves the browser to the chat when it is asked for from Settings open over the files', async () => {
	window.location.hash = '#/settings/browser';
	listWorkspaceFiles.mockResolvedValue([notes]);
	render(<MemoryRouter initialEntries={['/workspace?file=notes.txt']}><WorkspacePage /></MemoryRouter>);
	await screen.findByRole('textbox', { name: 'Editor' });
	const ask = new CustomEvent(APP_EVENTS.showBrowser, { cancelable: true });
	await act(async () => void window.dispatchEvent(ask));
	expect(ask.defaultPrevented).toBe(false);
	expect(browserCommand).not.toHaveBeenCalled();
	expect(sessionStorage.getItem('home-browser-hidden')).not.toBe('true');
});

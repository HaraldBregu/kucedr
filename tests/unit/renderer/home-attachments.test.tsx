import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { Provider } from '../../../src/renderer/src/components/app/base/page/Provider';
import Page from '../../../src/renderer/src/pages/home/Page';
import { SpacesContext } from '../../../src/renderer/src/spaces/context';
import { flush } from './flush';

const handleSubmit = jest.fn();
const setInput = jest.fn();
const useSuggestion = jest.fn();
const clearReply = jest.fn();
const triggerFileUpload = jest.fn();

jest.mock('../../../src/renderer/src/pages/home/Outline', () => ({ ChatOutline: () => null }));
jest.mock('@/contexts', () => ({ useApp: () => ({ chatOutline: false }) }));
jest.mock('../../../src/renderer/src/pages/home/Details', () => ({ ChatDetails: ({ open }: { open: boolean }) => <aside id="chat-information" aria-label="Chat information" hidden={!open}><input aria-label="Details search" /></aside> }));
jest.mock('../../../src/renderer/src/pages/home/Model', () => ({ Model: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Voice', () => ({ VoicePanel: () => null }));
jest.mock('../../../src/renderer/src/pages/home/bots/Panel', () => ({ BotPanel: () => null }));
jest.mock('../../../src/renderer/src/pages/home/Sidebar', () => ({ HomeSidebar: () => null }));
jest.mock('../../../src/renderer/src/pages/home/terminal/Terminal', () => ({ Terminal: () => null }));
let replyTo: { id: string; content: string } | null = null;
let input = '';
let messages: { id: string; role: string; content: string; tools?: [] }[] = [
	{ id: 'agent-welcome', role: 'agent', content: '', tools: [] },
];

jest.mock('@/lib/html', () => ({ html: jest.fn() }));

jest.mock('../../../src/renderer/src/pages/home/hooks', () => ({
	useHomeAgent: () => ({
		chatState: { messages },
		editUserMessage: jest.fn(),
		clearReply,
		followUps: [],
		replyTo,
		replyToMessage: jest.fn(),
		handleSubmit,
		historyLoading: false,
		input,
		inputRef: { current: null },
		isLoading: false,
		setInput,
		switchToTyping: jest.fn(),
		useSuggestion,
	}),
	useRealtimeVoice: () => ({
		analyser: null,
		elapsedMs: 0,
		end: jest.fn().mockResolvedValue(undefined),
		errorMessage: null,
		isActive: false,
		isMuted: false,
		requiresConfiguration: false,
		setMuted: jest.fn(),
		start: jest.fn().mockResolvedValue(false),
		status: 'idle',
		stream: null,
	}),
	useRealtimeDictation: () => ({
		cancel: jest.fn().mockResolvedValue(undefined),
		elapsedMs: 0,
		errorMessage: null,
		finish: jest.fn().mockResolvedValue(undefined),
		isMuted: false,
		setMuted: jest.fn(),
		start: jest.fn().mockResolvedValue(false),
		status: 'idle',
		stream: null,
	}),
	useAudioRecorder: () => ({
		cancel: jest.fn().mockResolvedValue(undefined),
		elapsedMs: 0,
		errorMessage: null,
		isMuted: false,
		setMuted: jest.fn(),
		start: jest.fn().mockResolvedValue(false),
		status: 'idle',
		stop: jest.fn().mockResolvedValue(undefined),
		stream: null,
	}),
	useVoiceButtonMode: () => 'disabled',
}));

jest.mock('@/components/audio-player', () => ({
	AudioPlayer: () => <div />,
}));

jest.mock('react-markdown', () => ({ defaultUrlTransform: (url: string) => url }));
jest.mock('@/components/prompt-kit/markdown', () => ({
	Markdown: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));

jest.mock('@/components/app/base/page', () => ({
	PageContainer: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	Split: ({ children, navigationActions }: { sidebar?: React.ReactNode; children?: React.ReactNode; navigationActions?: React.ReactNode }) => (
		<div>{navigationActions}{children}</div>
	),
}));

jest.mock('@/components/ui/chat-container', () => ({
	ChatContainerRoot: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	ChatContainerContent: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	ChatContainerScrollAnchor: () => <div />,
}));

jest.mock('@/components/ui/prompt-input', () => ({
	PromptInputAction: ({
		children,
		tooltip,
	}: {
		children?: React.ReactNode;
		tooltip?: React.ReactNode;
	}) => <div data-tooltip={tooltip}>{children}</div>,
	PromptInputActions: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	usePromptInput: () => ({ triggerFileUpload }),
}));

jest.mock('@/components/ui/dropdown-menu', () => ({
	DropdownMenu: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	DropdownMenuTrigger: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
	DropdownMenuContent: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	DropdownMenuItem: ({
		children,
		onSelect,
	}: {
		children?: React.ReactNode;
		onSelect?: () => void;
	}) => <button onClick={onSelect}>{children}</button>,
}));

jest.mock('@/components/ui/dialog', () => ({
	Dialog: ({ children, open }: { children?: React.ReactNode; open?: boolean }) =>
		open ? <div>{children}</div> : null,
	DialogContent: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	DialogDescription: ({ children }: { children?: React.ReactNode }) => <p>{children}</p>,
	DialogFooter: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	DialogHeader: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
	DialogTitle: ({ children }: { children?: React.ReactNode }) => <h2>{children}</h2>,
}));

jest.mock('@/components/ui/scroll-button', () => ({
	ScrollButton: () => <button type="button">Scroll</button>,
}));

jest.mock('../../../src/renderer/src/pages/home/components/AssistantMessage', () => ({
	AssistantMessage: () => <div />,
}));

jest.mock('../../../src/renderer/src/pages/home/components/UserMessage', () => ({
	UserMessage: () => <div />,
}));

jest.mock('@/components/prompt-editor', () => ({
	PromptEditor: ({
		value,
		onValueChange,
		header,
		leadingAction,
		footerContent,
		trailingAction,
		onFilesChange,
		filesAccept,
	}: {
		value: string;
		onValueChange: (value: string) => void;
		header?: React.ReactNode;
		leadingAction?: React.ReactNode;
		footerContent?: React.ReactNode;
		trailingAction?: React.ReactNode;
		onFilesChange?: (files: File[]) => void;
		filesAccept?: string;
	}) => (
		<div>
			{header}
			<input
				aria-label="Attachment files"
				type="file"
				multiple
				accept={filesAccept}
				onChange={(event) => onFilesChange?.(Array.from(event.target.files ?? []))}
			/>
			<textarea value={value} onChange={(event) => onValueChange(event.target.value)} />
			{leadingAction}
			{footerContent}
			{trailingAction}
		</div>
	),
}));

function renderPage(): void {
	render(
		<MemoryRouter>
			<Provider>
				<Page />
			</Provider>
		</MemoryRouter>
	);
}

describe('Home prompt attachments', () => {
	beforeEach(() => {
		localStorage.clear();
		Object.defineProperty(URL, 'createObjectURL', {
			configurable: true,
			value: jest.fn(() => 'blob:prompt-preview'),
		});
		Object.defineProperty(URL, 'revokeObjectURL', {
			configurable: true,
			value: jest.fn(),
		});
		Object.defineProperty(window, 'app', {
			configurable: true,
			value: {
				getPathForFile: (file: File) => `/tmp/${file.name}`,
				getThemeData: jest.fn(async () => ({ colors: {} })),
				onThemeModeChanged: jest.fn(() => () => undefined),
				getVault: jest.fn(async () => ({ notice: false })),
			},
		});
		Object.defineProperty(window, 'browserPane', {
			configurable: true,
			value: {
				onChanged: jest.fn(() => () => undefined),
				state: jest.fn(async () => ({ tabs: [], acting: [] })),
			},
		});
		Object.defineProperty(globalThis, 'ResizeObserver', {
			configurable: true,
			value: class {
				observe(): void { return undefined; }
				unobserve(): void { return undefined; }
				disconnect(): void { return undefined; }
			},
		});
		Object.defineProperty(window, 'agent', {
			configurable: true,
			value: {
				getRepository: jest.fn(async () => undefined),
				readPromptFile: jest.fn(async () => new Uint8Array([112, 110, 103])),
				dropPromptFile: jest.fn(async () => undefined),
				getPromptInputCapabilities: jest.fn(() => new Promise(() => undefined)),
				getWorkspaceLocation: jest.fn(async () => '/tmp/workspace'),
				listWorkspaceFiles: jest.fn(async () => []),
				onWorkspaceChanged: jest.fn(() => () => undefined),
				onSessionsChanged: jest.fn(() => () => undefined),
				getFolder: jest.fn(async () => '/tmp/workspace'),
				listSessions: jest.fn(async () => [
					{
						id: 'session-1',
						title: 'Planning chat',
						createdAtMs: 1,
						updatedAtMs: 1700000000000,
						category: 'main',
					},
				]),
			},
		});
		Object.defineProperty(window, 'workspaces', {
			configurable: true,
			value: { onChanged: jest.fn(() => () => undefined) },
		});
		Object.defineProperty(window, 'coder', {
			configurable: true,
			value: {
				activity: jest.fn(async () => ({ sessions: [], approvals: [] })),
				onActivityChanged: jest.fn(() => () => undefined),
			},
		});
		Object.defineProperty(window, 'events', {
			configurable: true,
			value: { board: jest.fn(async () => []), onChanged: jest.fn(() => () => undefined) },
		});
		Object.defineProperty(window, 'library', {
			configurable: true,
			value: {
				list: jest.fn(async () => [
					{
						name: 'library-photo.png',
						path: '/tmp/library/library-photo.png',
						relativePath: 'images/library-photo.png',
						size: 24,
						modifiedAt: '2026-10-08T00:00:00.000Z',
					},
					{
						name: 'library-notes.md',
						path: '/tmp/library/library-notes.md',
						relativePath: 'notes/library-notes.md',
						size: 12,
						modifiedAt: '2026-10-08T00:00:00.000Z',
					},
				]),
			},
		});
		handleSubmit.mockResolvedValue(true);
		triggerFileUpload.mockClear();
		useSuggestion.mockClear();
		replyTo = null;
		input = '';
		messages = [{ id: 'agent-welcome', role: 'agent', content: '', tools: [] }];
	});

	it.each([
		['/work/site/docs/plan.md', '/workspace?file=docs%2Fplan.md'],
		['/work/site-old/plan.md', '/'],
		['/work/other.md', '/'],
		['/work/site/tool.exe', '/'],
	])('opens %s in the viewer only when it is a file of the workspace that can be shown', async (path, shown) => {
		const Place = (): React.JSX.Element => {
			const { pathname, search } = useLocation();
			return <output>{pathname + search}</output>;
		};
		render(
			<MemoryRouter>
				<SpacesContext.Provider value={{ current: 'site', workspaces: [{ id: 'site', name: 'Site', folder: '/work/site' }] as never, select: jest.fn() }}>
					<Provider>
						<Page />
						<Place />
					</Provider>
				</SpacesContext.Provider>
			</MemoryRouter>
		);
		await flush();
		const event = new CustomEvent('kucedr:open-file', { detail: path, cancelable: true });
		act(() => void window.dispatchEvent(event));
		expect(screen.getByText(shown, { selector: 'output' })).toBeInTheDocument();
		expect(event.defaultPrevented).toBe(shown !== '/');
	});

	it('shows the discovery rows only for an empty chat', () => {
		messages = [{ id: 'user-message', role: 'user', content: '' }];
		renderPage();
		expect(screen.queryByRole('heading', { name: 'Recent chats' })).not.toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: 'Plugins' })).not.toBeInTheDocument();
		expect(screen.queryByRole('heading', { name: 'Configuration' })).not.toBeInTheDocument();
	});

	it('explains why voice input is disabled when speech-to-text is unavailable', async () => {
		renderPage();

		const voiceButton = await screen.findByRole('button', { name: 'Dictate' });
		expect(voiceButton).toBeDisabled();
		expect(voiceButton).toHaveAccessibleDescription(
			'Choose a speech-to-text provider and model in Settings.'
		);
	});

	it('keeps the picker available and disables Send with an empty prompt', async () => {
		renderPage();
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Add attachment' })).toBeEnabled()
		);
		expect(screen.getByRole('button', { name: 'Add attachment' })).toBeEnabled();
		expect(screen.getByRole('button', { name: 'Send message' })).toBeDisabled();
	});

	it('offers Library and computer sources from the attachment button', async () => {
		renderPage();
		fireEvent.click(await screen.findByRole('button', { name: 'Add attachment' }));

		expect(await screen.findByText('From Library')).toBeInTheDocument();
		expect(screen.getByText('From computer')).toBeInTheDocument();
		fireEvent.click(screen.getByText('From computer'));
		expect(triggerFileUpload).toHaveBeenCalledTimes(1);
	});

	it('adds selected app Library files to the prompt', async () => {
		input = 'Describe this';
		renderPage();
		fireEvent.click(await screen.findByRole('button', { name: 'Add attachment' }));
		fireEvent.click(await screen.findByText('From Library'));

		expect(await screen.findByRole('heading', { name: 'Add from Library' })).toBeInTheDocument();
		expect(screen.getByRole('img', { name: 'library-photo.png' })).toHaveAttribute(
			'src',
			'local-resource://file/tmp/library/library-photo.png'
		);
		fireEvent.click(await screen.findByRole('checkbox', { name: /library-notes\.md/ }));
		fireEvent.click(screen.getByRole('button', { name: 'Add 1' }));

		expect(await screen.findByText('library-notes.md')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Send message' })).toBeEnabled();
	});

	it('shows an image preview immediately after adding it from the Library', async () => {
		renderPage();
		fireEvent.click(await screen.findByText('From Library'));

		fireEvent.click(await screen.findByRole('checkbox', { name: /library-photo\.png/ }));
		fireEvent.click(screen.getByRole('button', { name: 'Add 1' }));

		expect(await screen.findByRole('img', { name: 'library-photo.png' })).toHaveAttribute(
			'src',
			'blob:prompt-preview'
		);
		expect(window.agent.readPromptFile).toHaveBeenCalledWith('/tmp/library/library-photo.png');
	});

	it('keeps a queued image visible and Send enabled', async () => {
		input = 'Describe this';
		renderPage();
		const picker = await screen.findByLabelText('Attachment files');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Add attachment' })).toBeEnabled()
		);
		fireEvent.change(picker, {
			target: { files: [new File(['png'], 'diagram.png', { type: 'image/png' })] },
		});
		expect(await screen.findByText('diagram.png')).toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Send message' })).toBeEnabled();

		expect(screen.getByRole('button', { name: 'Send message' })).toBeEnabled();
		expect(screen.getByText('diagram.png').closest('[data-slot="attachment"]')).toHaveAttribute(
			'data-state',
			'done'
		);
		expect(screen.getByText('PNG · 3 B')).toBeInTheDocument();
		expect(
			screen.queryByText('This file type is not supported by the selected model.')
		).not.toBeInTheDocument();
	});

	it('shows the selected file in an attachment card and removes it', async () => {
		renderPage();
		const picker = await screen.findByLabelText('Attachment files');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Add attachment' })).toBeEnabled()
		);
		fireEvent.change(picker, {
			target: { files: [new File(['png'], 'diagram.png', { type: 'image/png' })] },
		});

		const card = (await screen.findByText('diagram.png')).closest('[data-slot="attachment"]');
		expect(card).toHaveAttribute('data-state', 'done');
		expect(picker.parentElement).toContainElement(card);
		expect(card?.compareDocumentPosition(picker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(card?.querySelector('[data-slot="attachment-media"]')).toBeInTheDocument();
		expect(screen.getByText('PNG · 3 B')).toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: 'Remove diagram.png' }));
		expect(screen.queryByText('diagram.png')).not.toBeInTheDocument();
	});

	it('restores selected file paths in the composer after remount', async () => {
		renderPage();
		const picker = await screen.findByLabelText('Attachment files');
		fireEvent.change(picker, {
			target: { files: [new File(['png'], 'diagram.png', { type: 'image/png' })] },
		});
		await waitFor(() =>
			expect(localStorage.getItem('kucedr-prompt-attachments')).toContain('/tmp/diagram.png')
		);
		cleanup();
		renderPage();
		expect(await screen.findByText('diagram.png')).toBeInTheDocument();
		expect(window.agent.readPromptFile).toHaveBeenCalledWith('/tmp/diagram.png');
	});

	it('allows any file in the picker without showing the unsupported type message', async () => {
		input = 'Describe this';
		renderPage();
		const picker = await screen.findByLabelText('Attachment files');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Add attachment' })).toBeEnabled()
		);
		expect(picker).not.toHaveAttribute('accept');
		fireEvent.change(picker, {
			target: { files: [new File(['binary'], 'archive.zip', { type: 'application/zip' })] },
		});

		expect(await screen.findByText('archive.zip')).toBeInTheDocument();
		expect(screen.getByText('archive.zip').closest('[data-slot="attachment"]')).toHaveAttribute(
			'data-state',
			'done'
		);
		expect(screen.getByText('ZIP · 6 B')).toBeInTheDocument();
		expect(
			screen.queryByText('This file type is not supported by the selected model.')
		).not.toBeInTheDocument();
		expect(screen.getByRole('button', { name: 'Send message' })).toBeEnabled();
	});

	it('attaches dropped library files without inserting their paths into the editor', async () => {
		renderPage();
		const editor = screen.getByRole('textbox');
		const getData = jest.fn(() => '["notes/library-notes.md"]');
		fireEvent.drop(editor, { dataTransfer: { types: ['application/x-kucedr-library-items'], getData } });
		expect(await screen.findByText('library-notes.md')).toBeInTheDocument();
		expect(editor).toHaveValue('');
		expect(setInput).not.toHaveBeenCalled();
		await waitFor(() => expect(localStorage.getItem('kucedr-prompt-attachments')).toContain('/tmp/library/library-notes.md'));
	});

	it('clears submitted files immediately while the captured request continues', async () => {
		let resolveSubmit = (_accepted: boolean): void => {};
		handleSubmit.mockReturnValueOnce(
			new Promise<boolean>((resolve) => {
				resolveSubmit = resolve;
			})
		);
		input = 'Describe this';
		renderPage();
		const picker = await screen.findByLabelText('Attachment files');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Add attachment' })).toBeEnabled()
		);
		const file = new File(['png'], 'diagram.png', { type: 'image/png' });
		fireEvent.change(picker, { target: { files: [file] } });
		await screen.findByText('diagram.png');

		fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
		await waitFor(() => expect(handleSubmit).toHaveBeenCalledTimes(1));
		await waitFor(() => expect(screen.queryByText('diagram.png')).not.toBeInTheDocument());
		expect(handleSubmit).toHaveBeenCalledWith([file], expect.any(Function));
		resolveSubmit(false);
	});

	it('shows reply context alongside attachments and lets the user cancel it', async () => {
		replyTo = { id: 'assistant-one', content: 'The answer being discussed.' };
		renderPage();
		const picker = await screen.findByLabelText('Attachment files');
		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Add attachment' })).toBeEnabled()
		);
		fireEvent.change(picker, {
			target: { files: [new File(['png'], 'diagram.png', { type: 'image/png' })] },
		});

		expect(screen.getByRole('group', { name: 'Replying to Kucedr' })).toHaveTextContent(
			'The answer being discussed.'
		);
		expect(await screen.findByText('diagram.png')).toBeInTheDocument();
		fireEvent.click(screen.getByRole('button', { name: 'Cancel reply' }));
		expect(clearReply).toHaveBeenCalledTimes(1);
		expect(screen.getByText('diagram.png')).toBeInTheDocument();
	});
});

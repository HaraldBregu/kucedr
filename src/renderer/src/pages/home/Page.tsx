import {
	Suspense,
	lazy,
	memo,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type ReactElement,
} from 'react';
import { resize } from 'motion/react';
import {
	Bot,
	Globe,
	Link,
	Puzzle,
	Settings,
	SquareTerminal,
} from '@kucedr/icons';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ChatProgram } from '@shared/terminal';
import type { Editor } from '@tiptap/react';
import { Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import { ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { PageContainer, Split } from '@/components/app/base/page';
import { ErrorBoundary } from '@/components/app/base/ErrorBoundary';
import { PageLoadingSkeleton } from '@/components/app/base/PageLoadingSkeleton';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
	ChatContainerContent,
	ChatContainerRoot,
	ChatContainerScrollAnchor,
} from '@/components/ui/chat-container';
import {
	Empty,
	EmptyContent,
	EmptyDescription,
	EmptyHeader,
	EmptyTitle,
} from '@/components/ui/empty';
import { LogoView } from '@/components/app/base/logo-view';
import { BotAvatarView } from '@/components/app/bots/avatar';
import type { BotAvatar } from '@shared/bot';
import { PromptEditor } from '@/components/prompt-editor';
import { PromptSubmit } from '@/components/prompt-submit';
import {
	PromptInputActions,
} from '@/components/ui/prompt-input';
import { ScrollButton } from '@/components/ui/scroll-button';
import { useApp } from '@/contexts';
import { DEFAULT_CHAT_SESSION_ID, useChatSession } from '@/contexts/chat-session';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import { useKept } from '@/hooks/kept';
import { usePageContext } from '@/components/app/base/page/hooks/use-page-context';
import type { StickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { openBrowser } from './browser/open';
import { BrowserPane } from './browser/Pane';
import { useBrowserTabs } from './browser/state';
import { ReplyPreview } from './components/Reply';
import { ActiveSkills } from './components/Skills';
import { Branch } from './components/Branch';
import { Folder } from './components/Folder';
import { FollowUps } from './components/FollowUps';
import { LibraryPicker } from './components/LibraryPicker';
import { Messages } from './Messages';
import { holder } from './terminal/holder';
import { slot } from './terminal/slot';
import { useShells } from './terminal/context';
import { Terminal } from './terminal/Terminal';
import { ChatOutline } from './Outline';
import { ChatDetails } from './Details';
import { BotPanel } from './bots/Panel';
import { usePanelHidden } from './panel/hidden';
import { ChatPanel } from './panel/Panel';
import { HoverLinks } from './panel/Hover';
import { ChatDoc } from './panel/Doc';
import { TasksPanel } from '@/pages/tasks/Panel';
import { TaskLinks } from '@/pages/tasks/Links';
import { ChannelsPanel } from '@/pages/channels/Panel';
import { useStartedBot } from './bots/current';
import { ChatAnonymous } from './Anonymous';
import { ChatCoding } from './Coding';
import { ChatBackground } from './Background';
import { useActivity } from '@/hooks/activity';
import { ImageViewer } from '@/components/image-viewer';
import { libraryFileUrl } from '@/pages/library/url';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChatSearch } from './Search';
import { chatLinks, type ChatLink, type WorkspaceIndex } from './components/links';
import { workspaceIndex as readWorkspaceIndex } from './components/workspace';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import { LIBRARY_DRAG_TYPE } from '@/pages/library/drag';
import { droppedLibraryFiles } from './attachments/library';
import { Provider, welcomeMessage } from './context';
import {
	useHomeAgent,
} from './hooks';
import { HomeSidebar } from './Sidebar';
import { ExtensionPage, type OpenExtension } from './components/ExtensionPage';
import { Controls } from '@/bots/Controls';
import { Model } from './Model';
import { Usage } from './Usage';
import { Announcer } from './Announcer';
import { EncryptedNotice } from './Encrypted';
import { Failed } from './Failed';
import { AttachmentButton } from './attachments/Button';
import { AttachmentTray } from './attachments/Tray';
import { RecorderError } from './components/RecorderError';
import { VoiceButton } from './components/VoiceButton';
import { Talk } from './components/Talk';
import { VoicePanel } from './Voice';
import { useAttachments } from './hooks/useAttachments';
import { useVoiceInput } from './hooks/useVoiceInput';
import { useLatest } from './hooks/useLatest';
import { useVoiceMode } from './hooks/useVoiceMode';
import { useFreshChat } from '@/chat/fresh';
import { botPath, botPathSession, isChatPath } from '@/chat/path';
import { placeOf } from '@/chat/place';
import { APP_EVENTS } from '@/lib/events';
import { useSpaces } from '@/spaces/context';
import { workspaceFileType } from '@shared/workspace';

const LibraryPage = lazy(() => import('@/pages/library/Page'));
const BoardPage = lazy(() => import('@/pages/settings/pages/board/Page'));
const StableHomeSidebar = memo(HomeSidebar);
const StableModel = memo(Model);

function EmptyConversation({ avatar }: { readonly avatar?: BotAvatar }): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const hour = new Date().getHours();
	const greeting = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
	return (
		<Empty className="mx-auto max-w-2xl flex-none border-0 p-0">
			<EmptyHeader className="max-w-lg">
				{avatar ? (
					<BotAvatarView avatar={avatar} className="mb-2 size-16" />
				) : (
					<LogoView className="mb-2 size-10 !bg-current dark:!bg-current" />
				)}
				<EmptyTitle className="text-3xl font-bold leading-tight text-foreground">
					{t(`chat.empty.greeting.${greeting}`)}
				</EmptyTitle>
				<EmptyDescription>{t('chat.empty.description')}</EmptyDescription>
			</EmptyHeader>
			<EmptyContent className="max-w-none flex-row flex-wrap justify-center">
				<Button type="button" variant="outline" size="sm" onClick={() => navigate('/settings')}>
					<Settings />
					{t('chat.empty.settings')}
				</Button>
				<Button type="button" variant="outline" size="sm" onClick={() => window.dispatchEvent(new Event(APP_EVENTS.newBot))}>
					<Bot />
					{t('chat.empty.bot')}
				</Button>
				<Button type="button" variant="outline" size="sm" onClick={() => navigate('/settings/plugins')}>
					<Puzzle />
					{t('chat.empty.plugins')}
				</Button>
			</EmptyContent>
		</Empty>
	);
}

// function SpeakButton({
// 	text,
// 	disabled,
// 	onError,
// }: {
// 	readonly text: string;
// 	readonly disabled?: boolean;
// 	readonly onError: (message: string | null) => void;
// }): ReactElement {
// 	const [speaking, setSpeaking] = useState(false);

// 	const speak = async (): Promise<void> => {
// 		setSpeaking(true);
// 		onError(null);
// 		try {
// 			const result = await window.speech.synthesize({ text });
// 			await new Audio(`data:${result.mimeType};base64,${result.audio}`).play();
// 		} catch (error) {
// 			onError(
// 				error instanceof Error && error.message.trim()
// 					? error.message
// 					: 'Speech synthesis failed.'
// 			);
// 		} finally {
// 			setSpeaking(false);
// 		}
// 	};

// 	return (
// 		<PromptInputAction tooltip="Speak text">
// 			<Button
// 				type="button"
// 				variant="ghost"
// 				size="icon"
// 				className="size-8 rounded-full text-foreground hover:bg-muted"
// 				aria-label="Speak text"
// 				disabled={disabled || speaking}
// 				onClick={() => void speak()}
// 			>
// 				<Volume2 className="size-4" />
// 			</Button>
// 		</PromptInputAction>
// 	);
// }

function PageContent(): ReactElement {
	const voice = useVoiceMode();
	const { voiceMode, updateMode } = voice;
	const { sessionId: chatSessionId } = useChatSession();
	const startedBot = useStartedBot(chatSessionId);
	const { chatOutline, chatFullWidth } = useApp();
	const chatWidth = !chatFullWidth && 'max-w-4xl';
	const navigate = useNavigate();
	const workspaceRef = useRef<HTMLDivElement>(null);
	const composerRef = useRef<HTMLDivElement>(null);
	const chatScrollRef = useRef<StickToBottomContext>(null);
	const agent = useHomeAgent({ setMode: updateMode, bot: startedBot?.id, leave: useFreshChat() });
	useLatest(chatScrollRef, chatSessionId, agent.historyLoading);
	const [focusRequest, setFocusRequest] = useState(0);
	useEffect(() => {
		const requestFocus = (): void => setFocusRequest((current) => current + 1);
		window.addEventListener(APP_EVENTS.focusChatInput, requestFocus);
		return () => window.removeEventListener(APP_EVENTS.focusChatInput, requestFocus);
	}, []);
	useEffect(() => {
		if (focusRequest === 0 || agent.historyLoading) return;
		updateMode('chat');
		const frame = window.requestAnimationFrame(() => {
			composerRef.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus();
		});
		return () => window.cancelAnimationFrame(frame);
	}, [focusRequest, chatSessionId, agent.historyLoading, updateMode]);
	const [editor, setEditor] = useState<Editor | null>(null);
	const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
	const [previewsFor, setPreviewsFor] = useState<string | null>(null);
	const { t } = useTranslation();
	const [wholeChat, setWholeChat] = useState<string>();
	const showWholeChat = useCallback(() => setWholeChat(chatSessionId), [chatSessionId]);
	const [chatSearch, setChatSearch] = useState<{ query: string; position?: number; session?: string }>({ query: '' });
	const browser = useBrowserTabs();
	const [browserHidden, setBrowserHidden] = useKept('home-browser-hidden', false);
	const browserAlive = browser.tabs.length > 0;
	const browserOpen = browserAlive && !browserHidden && !browser.detached;
	const browserCovers = useIsMobile('(max-width: 999px)');
	const page = usePageContext();
	const appSidebar = !page.isMobile && page.state.sidebarOpen ? page.sidebarWidth : 0;
	// The tabs load after a reload, so only their closing shows the browser again.
	const browserWasAlive = useRef(false);
	useEffect(() => {
		if (browserWasAlive.current && !browserAlive) setBrowserHidden(false);
		browserWasAlive.current = browserAlive;
	}, [browserAlive, setBrowserHidden]);
	useEffect(() => {
		const show = (event: Event): void => {
			setBrowserHidden(false);
			const url = event instanceof CustomEvent && typeof event.detail === 'string' ? event.detail : undefined;
			event.preventDefault();
			void openBrowser(chatSessionId, url).catch(() => undefined);
		};
		window.addEventListener(APP_EVENTS.showBrowser, show);
		return () => window.removeEventListener(APP_EVENTS.showBrowser, show);
	}, [chatSessionId, setBrowserHidden]);
	const { current: space, workspaces } = useSpaces();
	const spaceFolder = workspaces.find((workspace) => workspace.id === space)?.folder;
	useEffect(() => {
		// A file of the workspace opens in its viewer, when that can show it.
		const open = (event: Event): void => {
			const { detail: path } = event as CustomEvent<string>;
			if (!spaceFolder || !path.startsWith(spaceFolder) || !/^[\\/]/.test(path.slice(spaceFolder.length)) || workspaceFileType(path).kind === 'unsupported') return;
			event.preventDefault();
			navigate({ pathname: '/workspace', search: `?${new URLSearchParams({ file: path.slice(spaceFolder.length + 1) })}` });
		};
		window.addEventListener(APP_EVENTS.openFile, open);
		return () => window.removeEventListener(APP_EVENTS.openFile, open);
	}, [navigate, spaceFolder]);
	const { open: shellShown, setOpen: setShellOpen, start: startShell } = useShells();
	const terminal = agent.harness?.terminal && (!agent.readOnly || agent.harness.program) ? agent.harness : undefined;
	// The workspace's drawer runs in its holder, which the page takes in over the chat while shown, the chat kept as it is and its
	// sidebars folded; closed, or in another workspace, its terminals run on and keep what they showed.
	const shellHolder = holder(space);
	useEffect(() => {
		if (shellShown) startShell();
	}, [shellShown, startShell]);
	const holdShell = useCallback(
		(node: HTMLDivElement | null): void => {
			if (node) return void node.appendChild(shellHolder);
			// Taken out with the focus in it, a terminal tells nothing of having lost it; the chat has it then.
			window.terminalAPI.focus(false);
			setTimeout(() => {
				if (document.activeElement === document.body) composerRef.current?.querySelector<HTMLElement>('[role="textbox"]')?.focus();
			});
		},
		[shellHolder]
	);
	const holdBar = useCallback(
		(node: HTMLDivElement | null): void => {
			if (node) node.appendChild(slot(space, 'bar'));
		},
		[space]
	);
	const location = useLocation();
	const [openExtension, setOpenExtension] = useState<OpenExtension | null>(
		(location.state as { openExtension?: OpenExtension } | null)?.openExtension ?? null
	);
	useEffect(() => {
		// The terminal shows in the place of an app's page, never under it.
		const show = (): void => {
			setOpenExtension(null);
			setShellOpen(true);
		};
		const toggle = (): void => (openExtension && isChatPath(location.pathname) ? show() : setShellOpen((open) => !open));
		const key = (event: KeyboardEvent): void => {
			if (!event.ctrlKey || event.key !== '`') return;
			event.preventDefault();
			toggle();
		};
		window.addEventListener(APP_EVENTS.showTerminal, show);
		window.addEventListener('keydown', key, true);
		return () => {
			window.removeEventListener(APP_EVENTS.showTerminal, show);
			window.removeEventListener('keydown', key, true);
		};
	}, [openExtension, location.pathname, setShellOpen]);
	const [modelContext, setModelContext] = useState<{ providerId: string; modelId: string; contextWindow?: number; harness?: { id: string; name: string } }>();
	// The coding agent that answers in the chat: the one picked in its prompt, which a bot's chat also has from whoever started it.
	const coder = agent.harness ?? modelContext?.harness;
	const files = useAttachments({ sessionId: chatSessionId, harnessId: coder?.id, model: modelContext });
	const { attachments, error: attachmentError, setError: setAttachmentError, accept: filesAccept, add: addFiles, addLibrary: addLibraryFiles, remove: removeAttachment } = files;
	const {
		busy: voiceBusy,
		buttonMode: voiceButtonMode,
		disabledReason: voiceButtonDisabledReason,
		error: voiceErrorMessage,
		errorAction: voiceErrorAction,
		start: startDictation,
		cancel: cancelDictation,
		confirm: confirmDictation,
		send: submitPrompt,
		elapsedMs: activeVoiceElapsedMs,
		muted: activeVoiceMuted,
		stream: activeVoiceStream,
		setMuted: activeVoiceSetMuted,
		status: voiceStatus,
	} = useVoiceInput({ voice, editor, sessionId: chatSessionId, loading: agent.isLoading, onSend: () => void files.send(agent, () => setChatSearch({ query: '' })), onSettings: () => navigate('/settings/general/media/microphone'), model: (agent.bot ?? startedBot)?.transcription });
	const libraryOpen = location.pathname === '/library';
	const boardOpen = location.pathname === '/board';
	const taskRoute = matchPath('/tasks/:taskId/:sessionId?', location.pathname)?.params;
	const channelRoute = matchPath('/channels/:channelId', location.pathname)?.params;
	const historyOpen = Boolean(taskRoute ?? channelRoute);
	const pageOpen = libraryOpen || boardOpen || historyOpen;
	const [historyList, setHistoryList] = useState<HTMLDivElement | null>(null);
	const [historyTitle, setHistoryTitle] = useState<HTMLDivElement | null>(null);
	// A task page has a container on the right only for the session open; a channel page always shows its chat there.
	// Beside it, or beside a document or the browser, the page's settings start narrow and keep their width as the window changes.
	const historySide = Boolean(channelRoute ?? taskRoute?.sessionId);
	// The terminal fills the page where the chat would show, and the navigation bar names it and holds its actions.
	const shellPage = shellShown && !pageOpen && !openExtension;
	useEffect(() => {
		// With its prompt out of sight a dictation ends as Confirm does, and the microphone goes off.
		if (pageOpen || openExtension || shellShown) updateMode('chat');
	}, [pageOpen, openExtension, shellShown, updateMode]);
	// The call in the chat, which ends when the page goes anywhere else. The history keeps nothing of it, so only Voice starts one.
	const [call, setCall] = useState<{ readonly chat: string; readonly place: string }>();
	const place = placeOf(location);
	const voiceCall = call?.chat === chatSessionId && call.place === place;
	if (call && !voiceCall) setCall(undefined);
	const shown = useRef(place);
	useEffect(() => {
		const { openExtension: requested, terminal } = (location.state ?? {}) as { openExtension?: OpenExtension; terminal?: boolean };
		if (terminal && shown.current !== place) setOpenExtension(null);
		shown.current = place;
		if (!requested) return;
		setOpenExtension(requested);
		navigate(location, { replace: true, state: null });
	}, [location, navigate, place]);

	useEffect(() => {
		const open = (event: Event): void =>
			setOpenExtension((event as CustomEvent<OpenExtension>).detail);
		const close = (): void => setOpenExtension(null);
		const show = (): void => {
			close();
			updateMode('chat');
		};
		const search = (event: Event): void => {
			setChatSearch((event as CustomEvent<{ query: string; position: number; session: string }>).detail);
		};
		window.addEventListener(APP_EVENTS.openExtension, open);
		window.addEventListener(APP_EVENTS.focusChatInput, close);
		window.addEventListener(APP_EVENTS.dictate, close);
		window.addEventListener(APP_EVENTS.showChat, show);
		window.addEventListener(APP_EVENTS.searchChat, search);
		return () => {
			window.removeEventListener(APP_EVENTS.openExtension, open);
			window.removeEventListener(APP_EVENTS.focusChatInput, close);
			window.removeEventListener(APP_EVENTS.dictate, close);
			window.removeEventListener(APP_EVENTS.showChat, show);
			window.removeEventListener(APP_EVENTS.searchChat, search);
		};
	}, [updateMode]);
	// A bot's chat opened by its session alone, from a notification or a list, moves to the bot's address; one whose bot is gone moves to /home.
	const botId = (agent.bot ?? startedBot)?.id;
	const botKnown = Boolean(botId) || (agent.known && !agent.opening);
	useEffect(() => {
		// Settings over the page keeps the address; the chat moves once it is closed.
		if (!botKnown || !isChatPath(location.pathname) || window.location.hash.startsWith('#/settings')) return;
		const named = botPathSession(location.pathname);
		if (named && named !== chatSessionId) return;
		// What a navigation asks for is taken out of its state first.
		const state = location.state as { event?: string; newBot?: boolean; openExtension?: OpenExtension } | null;
		if (state?.event || state?.newBot || state?.openExtension) return;
		const path = botId ? botPath(botId, chatSessionId) : '/home';
		if (path !== location.pathname) navigate(path, { replace: true, state: { ...state, place } });
	}, [botId, botKnown, chatSessionId, location, place, navigate]);
	useEffect(() => {
		// A chat that cannot be written in hands what is asked to a new one, which opens at /home.
		if (!agent.readOnly) return;
		const ask = (): void => void navigate('/home');
		window.addEventListener(APP_EVENTS.askChat, ask);
		return () => window.removeEventListener(APP_EVENTS.askChat, ask);
	}, [agent.readOnly, navigate]);
	const [requestedEvent, setRequestedEvent] = useState<string>();
	useEffect(() => {
		const event = (location.state as { event?: string } | null)?.event;
		if (!event) return;
		setRequestedEvent(event);
		navigate(location.pathname, { replace: true, state: null });
	}, [location.state, location.pathname, navigate]);
	useEffect(() => {
		if (!requestedEvent || agent.opening) return;
		const timer = window.setTimeout(() => {
			setRequestedEvent(undefined);
			window.dispatchEvent(new Event(requestedEvent));
		});
		return () => window.clearTimeout(timer);
	}, [requestedEvent, agent.opening]);
	const [online, setOnline] = useState(navigator.onLine);
	useEffect(() => {
		const update = (): void => setOnline(navigator.onLine);
		window.addEventListener('online', update);
		window.addEventListener('offline', update);
		return () => {
			window.removeEventListener('online', update);
			window.removeEventListener('offline', update);
		};
	}, []);
	const visibleMessages = useMemo(
		() => (agent.opening ? [] : agent.chatState.messages.filter((message) => message.id !== welcomeMessage.id)),
		[agent.chatState.messages, agent.opening]
	);
	const promptHistory = useMemo(
		() =>
			visibleMessages.flatMap((message) =>
				message.role === 'user' && message.content !== '' ? [message.content] : []
			),
		[visibleMessages]
	);
	const activeSkillIds = useMemo(() => {
		for (const message of [...agent.chatState.messages].reverse()) {
			if (message.role === 'agent' && message.skillIds !== undefined) return message.skillIds;
		}
		return [];
	}, [agent.chatState.messages]);
	const lastMessage = agent.chatState.messages.at(-1);
	const showEmptyConversation =
		visibleMessages.length === 0 && !agent.isLoading && !agent.historyLoading && !agent.opening;
	const [workspaceIndex, setWorkspaceIndex] = useState<WorkspaceIndex>();
	const staleIndexRef = useRef(true);
	useEffect(() => {
		const stale = (): void => {
			staleIndexRef.current = true;
		};
		const offFiles = window.agent.onWorkspaceChanged(stale);
		const offFolder = window.workspaces.onChanged(stale);
		return () => {
			offFiles();
			offFolder();
		};
	}, []);
	useEffect(() => {
		// Read again after every run, as not every change is told, such as those in a folder that was moved.
		if (agent.isLoading) staleIndexRef.current = true;
		if (agent.isLoading || !staleIndexRef.current) return;
		staleIndexRef.current = false;
		void readWorkspaceIndex().then(setWorkspaceIndex).catch(() => {
			staleIndexRef.current = true;
		});
	}, [agent.isLoading, chatSessionId]);
	const [chatFolder, setChatFolder] = useState<{ session: string; path?: string }>();
	useEffect(() => {
		let active = true;
		void window.agent
			.getFolder(chatSessionId)
			.then((path) => active && setChatFolder({ session: chatSessionId, path }))
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [chatSessionId, workspaceIndex]);
	// Relative paths start in the folder the chat works in, such as its worktree.
	const folder = (chatFolder?.session === chatSessionId ? chatFolder.path : undefined) ?? (agent.bot ?? startedBot)?.folder;
	const chatIndex = useMemo(() => workspaceIndex && { ...workspaceIndex, folder }, [workspaceIndex, folder]);
	const links = useMemo(() => chatLinks(visibleMessages, chatIndex), [visibleMessages, chatIndex]);
	useEffect(() => {
		setChatSearch((current) => (!current.query || current.session === chatSessionId ? current : { query: '' }));
	}, [chatSessionId]);
	const activity = useActivity(chatSessionId);
	const codingSessions = useMemo(() => activity.sessions.filter((session) => session.chatId === chatSessionId), [activity.sessions, chatSessionId]);
	const sources = (links.length > 0 || codingSessions.length > 0) && !showEmptyConversation;
	const [sourcesPopover, setSourcesPopover] = useState(false);
	if (sourcesPopover && !browserCovers) setSourcesPopover(false);
	const [mainChat, setMainChat] = useState(false);
	const nextMainChat = !(agent.bot ?? startedBot) && !showEmptyConversation;
	if (!agent.opening && !agent.historyLoading && mainChat !== nextMainChat) setMainChat(nextMainChat);
	const composerShown = !(agent.readOnly || terminal || agent.opening || historyOpen);
	useLayoutEffect(() => {
		const composer = composerRef.current;
		if (!composer) return;
		const updateSpacing = (): void => {
			workspaceRef.current?.style.setProperty('--composer-height', `${composer.offsetHeight}px`);
			const scrollState = chatScrollRef.current?.state;
			if (scrollState?.isAtBottom) scrollState.scrollTop = scrollState.calculatedTargetScrollTop;
		};
		updateSpacing();
		return resize(composer, updateSpacing);
	}, [showEmptyConversation, voiceCall, composerShown]);
	const attachmentDisabled = voiceMode !== null || voiceBusy;

	const attachmentButton =
		voiceMode === 'dictation' ? undefined : (
			<AttachmentButton
				disabled={attachmentDisabled || filesAccept === ''}
				disabledReason={filesAccept === '' ? t('slash.noFiles', "This model doesn't accept files.") : undefined}
				onLibrarySelect={() => setLibraryPickerOpen(true)}
			/>
		);

	const modelSelect = (
		<div className="flex min-w-0 items-center gap-0.5 text-xs text-muted-foreground">
			{agent.bot ? <Controls sessionId={chatSessionId} input={agent.input} onInput={agent.setInput} /> : null}
			<StableModel sessionId={chatSessionId} onContext={setModelContext} compact />
		</div>
	);

	const voiceButton = (
		<VoiceButton
			onVoiceModeRequest={() => void startDictation()}
			disabled={voiceBusy || agent.isLoading}
			disabledReason={voiceButtonDisabledReason}
			mode={voiceButtonMode}
			className="size-8 rounded-full [&_svg]:size-4"
		/>
	);

	const composer = (
		<div
			ref={composerRef}
			data-slot="home-composer-shell"
			onDragOverCapture={(event) => {
				const types = event.dataTransfer.types;
				if (attachmentDisabled || !(types.includes(LIBRARY_DRAG_TYPE) || types.includes('Files'))) return;
				event.preventDefault();
				event.stopPropagation();
				event.dataTransfer.dropEffect = 'copy';
			}}
			onPasteCapture={(event) => {
				// ponytail: rich-text pastes (Word, Excel) also carry an image; text/html keeps those as text
				if (attachmentDisabled || event.clipboardData.files.length === 0 || event.clipboardData.types.includes('text/html')) return;
				event.preventDefault();
				addFiles(Array.from(event.clipboardData.files));
			}}
			onDropCapture={(event) => {
				const types = event.dataTransfer.types;
				if (!(types.includes(LIBRARY_DRAG_TYPE) || types.includes('Files'))) return;
				event.preventDefault();
				event.stopPropagation();
				if (attachmentDisabled) return;
				setAttachmentError(null);
				if (!types.includes(LIBRARY_DRAG_TYPE)) {
					addFiles(Array.from(event.dataTransfer.files));
					return;
				}
				void droppedLibraryFiles(event.dataTransfer.getData(LIBRARY_DRAG_TYPE)).then(addLibraryFiles).catch(() => setAttachmentError(t('attachments.libraryFailed', 'Could not attach Library files. Please try again.')));
			}}
			className="absolute inset-x-0 bottom-0 z-20 flex justify-center pb-4 pt-3"
		>
			<div className={cn('pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-10 bg-background px-4 bg-clip-content', chatWidth)} />
			<div className={cn('mx-auto w-full px-4', chatWidth)}>
				{online ? null : (
					<p role="status" className="mb-2 text-xs text-muted-foreground">
						{t('chat.offline', "You're offline. Local models still work; cloud models, web search and connected services need a connection.")}
					</p>
				)}
				<ChatBackground sessionId={chatSessionId} />
				{attachmentError && <p role="alert" className="mb-2 text-xs text-destructive">{attachmentError}</p>}
				<RecorderError
					message={voiceErrorMessage}
					actionLabel={voiceErrorAction?.label}
					onAction={voiceErrorAction?.action}
				/>
				{coder ? null : <ActiveSkills skillIds={activeSkillIds} disabled={agent.isLoading} onRemove={agent.unloadSkill} />}
				<FollowUps followUps={agent.followUps} onRemove={agent.removeFollowUp} />
				<div data-slot="home-composer-container" className="relative flex flex-col bg-background">
					<div className="pointer-events-none absolute inset-x-0 bottom-full h-12 bg-gradient-to-b from-transparent to-background" />
					<PromptEditor
						key={showEmptyConversation ? 'empty' : 'chat'}
						placeholder={showEmptyConversation ? t('composer.askAnything', 'Ask anything') : agent.isLoading ? t('composer.sendFollowUp', 'Send follow-up') : t('chat.message.reply', 'Reply')}
						ariaLabel={t('composer.message', 'Message your assistant')}
						value={agent.input}
						expanded={false}
						onValueChange={agent.setInput}
						skillIds={activeSkillIds}
						skills={(agent.bot ?? startedBot)?.skills}
						harness={coder}
						bot={(agent.bot ?? startedBot)?.id}
						history={promptHistory}
						isLoading={agent.isLoading}
						maxHeight={360}
						onSubmit={submitPrompt}
						textareaRef={agent.inputRef}
						onEditorReady={setEditor}
						header={agent.replyTo || attachments.length > 0 ? (
							<>
								{agent.replyTo ? <ReplyPreview name={(agent.bot ?? startedBot)?.name} content={agent.replyTo.content} onCancel={agent.clearReply} /> : null}
								{attachments.length > 0 ? <AttachmentTray attachments={attachments} onRemove={removeAttachment} /> : null}
							</>
						) : undefined}
						leadingAction={attachmentButton}
						footerContent={modelSelect}
						voiceMode={voiceMode === 'dictation' ? voiceMode : null}
						voiceElapsedMs={activeVoiceElapsedMs}
						voiceMuted={activeVoiceMuted}
						voiceMediaStream={activeVoiceStream}
						voiceAnalyser={null}
						voiceStatus={voiceStatus}
						voiceWaveformActive={!voiceBusy && !activeVoiceMuted}
						onVoiceMutedChange={activeVoiceSetMuted}
						onVoiceCancel={() => void cancelDictation()}
						onVoiceConfirm={() => void confirmDictation()}
						onFilesChange={addFiles}
						filesAccept={filesAccept}
						wrapperClassName="max-w-none"
						detachedControls
						className="w-full"
						trailingAction={
							<PromptInputActions className="justify-end gap-1.5">
								<Talk disabled={voiceBusy} onStart={() => setCall({ chat: chatSessionId, place })} />
								{voiceButton}
								{agent.isLoading ? <PromptSubmit isLoading onAction={agent.stopResponse} /> : null}
								{!agent.isLoading || agent.input.trim() ? (
									<PromptSubmit isLoading={false} disabled={!agent.input.trim() && !attachments.length} onAction={submitPrompt} />
								) : null}
							</PromptInputActions>
						}
					/>
					<div className="flex items-start justify-end gap-2">
						<div className="mr-auto flex min-w-0 shrink-[999] items-start gap-1">
							<Folder sessionId={chatSessionId} />
							<Branch
								sessionId={chatSessionId}
								busy={agent.isLoading}
								onStart={(id, bot) => navigate(bot ? botPath(bot, id) : '/home', bot ? undefined : { state: { chat: id } })}
							/>
						</div>
						{modelContext?.modelId && !modelContext.harness ? (
							<Usage
								sessionId={chatSessionId}
								providerId={modelContext.providerId}
								modelId={modelContext.modelId}
								contextWindow={modelContext.contextWindow}
								messages={agent.chatState.messages}
								draft={agent.input}
								hasAttachments={attachments.length > 0}
							/>
						) : null}
					</div>
				</div>
			</div>
		</div>
	);

	const [viewerIndex, setViewerIndex] = useState<number | null>(null);
	const images = useMemo(() => links.flatMap((link) => (link.kind === 'asset' && workspaceFileType(link.name).kind === 'image' ? [{ src: libraryFileUrl(link.path), alt: link.name }] : [])), [links]);
	const openLink = useCallback((link: ChatLink): void => {
		setSourcesPopover(false);
		if (link.kind === 'asset') {
			if (workspaceFileType(link.name).kind === 'image') setViewerIndex(images.findIndex((image) => image.alt === link.name && image.src === libraryFileUrl(link.path)));
			else void window.app.openVideo(link.path).catch(() => undefined);
		} else if (link.kind === 'web') {
			setBrowserHidden(false);
			void window.browserPane.command({ command: 'new', chat: chatSessionId, url: link.url, route: link.route }).catch(() => undefined);
		} else if (link.kind === 'folder') {
			void window.agent.revealWorkspaceEntry(link.path).catch(() => undefined);
		} else {
			navigate({ pathname: '/workspace', search: `?${new URLSearchParams({ file: link.path })}` });
		}
	}, [images, chatSessionId, navigate, setBrowserHidden]);
	const [doc, setDoc] = useKept<{ readonly chat: string; readonly file: WorkspaceTreeEntry } | undefined>('home-doc', undefined);
	// A task page keeps its own document, beside its sessions.
	const docKey = taskRoute?.taskId ? `task:${taskRoute.taskId}` : chatSessionId;
	// On a task page the right sidebar shows one of them: the document or the browser.
	const taskPage = Boolean(taskRoute);
	const openPanelLink = useCallback((link: ChatLink): void => {
		if (link.kind === 'file' && !browserCovers) {
			setDoc({ chat: docKey, file: { type: 'file', path: link.path, name: link.name } });
			if (taskPage) setBrowserHidden(true);
			return;
		}
		if (taskPage && link.kind === 'web') setDoc(undefined);
		openLink(link);
	}, [docKey, browserCovers, taskPage, openLink, setDoc, setBrowserHidden]);
	const loadPreviews = useCallback(() => setPreviewsFor(chatSessionId), [chatSessionId]);
	const chatPanel = usePanelHidden(shellShown || browserOpen);
	const panelShown = !pageOpen && !browserCovers && mainChat && links.length > 0;
	const panelOpen = panelShown && !chatPanel.hidden;
	// The documents and links of the open task session, shown in a details container as the chat sidebar shows a chat's.
	const [taskLinks, setTaskLinks] = useState<{ readonly session: string; readonly links: readonly ChatLink[] }>();
	const showTaskLinks = useCallback((session: string, links: readonly ChatLink[]): void => setTaskLinks({ session, links }), []);
	// The session whose details were closed; they show again for the next session opened.
	const [linksClosed, setLinksClosed] = useKept<string | undefined>('home-details-closed', undefined);
	if (linksClosed && linksClosed !== taskRoute?.sessionId) setLinksClosed(undefined);
	const taskLinksShown =
		!browserCovers && Boolean(taskRoute?.sessionId) && taskLinks?.session === taskRoute?.sessionId && Boolean(taskLinks?.links.length) && linksClosed !== taskRoute?.sessionId;
	const docShown = !browserCovers && doc?.chat === docKey && (taskPage || (!pageOpen && !showEmptyConversation));
	const browserHere = browserOpen && (!pageOpen || historyOpen);
	useEffect(() => {
		// The browser takes the document's place on a task page, as a link opened from its details does.
		if (!taskPage) return;
		const close = (): void => setDoc(undefined);
		window.addEventListener(APP_EVENTS.showBrowser, close);
		return () => window.removeEventListener(APP_EVENTS.showBrowser, close);
	}, [taskPage, setDoc]);
	const browserSide = browserHere && !browserCovers;
	const historyBeside = historyOpen && (historySide || docShown || browserSide);
	const panelIds = useMemo(
		() => ['home-chat', ...(historySide ? ['home-history'] : []), ...(panelOpen ? ['home-chat-panel'] : []), ...(taskLinksShown ? ['home-task-links'] : []), ...(docShown ? ['home-chat-doc'] : []), ...(browserSide ? ['home-browser'] : [])],
		[historySide, panelOpen, taskLinksShown, docShown, browserSide]
	);
	const browserLayout = useDefaultLayout({ id: 'home-browser', onlySaveAfterUserInteractions: true, panelIds });
	const sourcesPopoverButton = sources && links.length > 0 && !(agent.bot ?? startedBot) ? (
		<Popover open={sourcesPopover} onOpenChange={setSourcesPopover}>
			<Tooltip>
				<TooltipTrigger render={<PopoverTrigger asChild><Button type="button" variant="ghost" size="sm" className="h-8 gap-1 rounded-full px-2 text-xs tabular-nums dark:hover:bg-accent" aria-label={t('chat.sources.title')}><Link className="size-4" />{links.length}</Button></PopoverTrigger>} />
				<TooltipContent side="bottom">{t('chat.sources.title')}</TooltipContent>
			</Tooltip>
			<PopoverContent align="end" className="flex max-h-[min(70vh,36rem)] w-80 flex-col border-0 bg-transparent p-0 shadow-lg">
				<ChatDetails links={links} previews={Boolean(chatSessionId) && previewsFor === chatSessionId} busy={agent.isLoading} onPreviews={() => setPreviewsFor(chatSessionId)} onOpen={openLink} />
			</PopoverContent>
		</Popover>
	) : undefined;
	const panelButtons = (
		<>
			{sources && !browserCovers && codingSessions.length > 0 && (agent.bot ?? startedBot) ? (
				<Popover>
					<Tooltip>
						<TooltipTrigger render={<PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-8 rounded-full dark:hover:bg-accent" aria-label={t('chat.coding.title')}><SquareTerminal className="size-4" /></Button></PopoverTrigger>} />
						<TooltipContent side="bottom">{t('chat.coding.title')}</TooltipContent>
					</Tooltip>
					<PopoverContent align="end" className="flex max-h-[min(70vh,36rem)] w-80 flex-col border-0 bg-transparent p-0 shadow-lg">
						<ChatCoding sessions={codingSessions} />
					</PopoverContent>
				</Popover>
			) : null}
			{chatSessionId !== DEFAULT_CHAT_SESSION_ID && !(agent.bot ?? startedBot) ? <ChatAnonymous sessionId={chatSessionId} empty={showEmptyConversation} /> : null}
		</>
	);

	return (
		<PageContainer className="overflow-hidden text-foreground">
			<ResizablePanelGroup orientation="horizontal" defaultLayout={browserLayout.defaultLayout} onLayoutChanged={browserLayout.onLayoutChanged}>
			<ResizablePanel
				id="home-chat"
				minSize={historyOpen ? appSidebar + 400 : browserSide ? 600 : 0}
				defaultSize={historyBeside ? appSidebar + 400 : undefined}
				groupResizeBehavior={historyBeside ? 'preserve-pixel-size' : undefined}
				className="min-w-0"
			>
			<ResizablePanelGroup orientation="horizontal" className="min-w-0">
			<ResizablePanel id="home-main" minSize={historyOpen ? appSidebar + 400 : 0} className="min-w-0">
			<Split
				className="min-w-0"
				navigationTitle={pageOpen ? undefined : (agent.bot ?? startedBot)?.name}
				navigationContent={historyOpen ? <div ref={setHistoryTitle} className="contents" /> : undefined}
				navigationPage={shellPage ? t('terminal.title', 'Terminal') : undefined}
				navigationActions={
					pageOpen ? undefined : (
						<>
							{shellPage && <div ref={holdBar} className="contents" />}
							<div className={shellPage ? 'hidden' : 'contents'}>
								{browserCovers ? sourcesPopoverButton : undefined}
								<div id="terminal-slot" className="contents" />
							</div>
						</>
					)
				}
				navigationEnd={
					pageOpen ? undefined : (
						<div className={shellPage ? 'hidden' : 'contents'}>
							<div id="bot-panel-slot" className="contents" />
							<div id="chat-panel-slot" className="contents" />
						</div>
					)
				}
				sidebar={
					<StableHomeSidebar
						refreshKey={`${chatSessionId}:${agent.isLoading}`}
						openExtension={openExtension}
					/>
				}
			>
				{libraryOpen && (
					<div className="min-h-0 flex-1 overflow-y-auto">
						<ErrorBoundary level="route">
							<Suspense fallback={<PageLoadingSkeleton />}>
								<LibraryPage />
							</Suspense>
						</ErrorBoundary>
					</div>
				)}
				{boardOpen && (
					<div className="min-h-0 flex-1 overflow-y-auto">
						<ErrorBoundary level="route">
							<Suspense fallback={<PageLoadingSkeleton />}>
								<BoardPage key={space} />
							</Suspense>
						</ErrorBoundary>
					</div>
				)}
				{historyOpen && <div ref={setHistoryList} className="min-h-0 flex-1 overflow-y-auto" />}
				{openExtension && !pageOpen && (
					<ExtensionPage extension={openExtension} onClose={() => setOpenExtension(null)} />
				)}
				<div className={cn('relative flex min-h-0 min-w-0 flex-1 flex-col', (pageOpen || openExtension) && 'hidden')}>
				<div
					ref={workspaceRef}
					data-slot="home-workspace"
					inert={shellShown}
					className="@container/chat relative isolate flex min-h-0 min-w-0 flex-1 flex-col bg-background text-foreground"
				>
					<Announcer key={chatSessionId} message={lastMessage} loading={agent.isLoading} />
					<EncryptedNotice />
					{(!showEmptyConversation || (browserAlive && !browserOpen) || chatSessionId !== DEFAULT_CHAT_SESSION_ID) && (
						<div className="absolute right-2 top-3 z-40 flex items-start gap-1 sm:right-3">
							{browserAlive && !browserOpen ? (
								<Tooltip>
									<TooltipTrigger
										render={
											<Button
												type="button"
												variant="ghost"
												size="icon"
												className="rounded-full"
												aria-label={t('browserPane.show', 'Show browser')}
												onClick={() => {
													if (browser.detached) void window.browserPane.detach().catch(() => undefined);
													else setBrowserHidden(false);
												}}
											>
												<Globe className="size-4" />
											</Button>
										}
									/>
									<TooltipContent side="bottom">{t('browserPane.show', 'Show browser')}</TooltipContent>
								</Tooltip>
							) : null}
							<div className="flex flex-col items-center gap-1">
								{panelButtons}
							</div>
						</div>
					)}
					{terminal ? (
						<div className="flex min-h-0 flex-1 flex-col">
							<Terminal key={chatSessionId} program={(terminal.program ?? terminal.id) as ChatProgram} cwd={terminal.folder} session={chatSessionId} bot={(agent.bot ?? startedBot)?.id} />
						</div>
					) : showEmptyConversation ? (
						<div className="flex min-h-0 flex-1 overflow-y-auto pb-[var(--composer-height,7rem)]">
							<div className="m-auto flex w-full max-w-3xl flex-col items-center px-4 py-10">
								{agent.historyError ? (
									<Failed onRetry={agent.retryHistory} />
								) : (
									voiceCall ? null : <EmptyConversation avatar={(agent.bot ?? startedBot)?.avatar} />
								)}
							</div>
						</div>
					) : (
						<>
							<ChatContainerRoot
								className="min-h-0 p-0 [scrollbar-gutter:auto]"
								contextRef={chatScrollRef}
							>
								<ChatContainerContent className={cn('mx-auto min-h-full w-full gap-5 pt-6', chatWidth, chatOutline ? 'px-12' : 'px-8')}>
									<Messages
										sessionId={voiceMode === null ? chatSessionId : undefined}
										messages={visibleMessages}
										isLoading={agent.isLoading}
										voiceMode={voiceMode !== null}
										activeAgentId={agent.chatState.activeAgentId}
										onEdit={agent.editUserMessage}
										onReply={agent.replyToMessage}
										onRegenerate={agent.regenerate}
										onContinue={agent.continueReply}
										readOnly={agent.readOnly || historyOpen}
										coding={Boolean(coder)}
										bot={agent.bot ?? startedBot}
										all={wholeChat === chatSessionId || Boolean(chatSearch.query)}
									/>
									<ChatContainerScrollAnchor className="h-[calc(var(--composer-height,7rem)+3rem)]" />
								</ChatContainerContent>
								{chatOutline && <ChatOutline key={chatSessionId} messages={visibleMessages} onAll={showWholeChat} />}
								<div className="pointer-events-none absolute inset-x-0 bottom-[calc(var(--composer-height,7rem)+0.75rem)] z-30 px-4">
									<div className={cn('mx-auto flex w-full justify-center', chatWidth)}>
										<ScrollButton
											type="button"
											aria-label={t('chat.scrollToLatest', 'Scroll to latest')}
											className="pointer-events-auto dark:bg-muted dark:hover:bg-accent"
										/>
									</div>
								</div>
							</ChatContainerRoot>
							{(agent.bot ?? startedBot) && links.length > 0 && (
								<HoverLinks
									key={chatSessionId}
									area={workspaceRef}
									composer={composerRef}
									links={links}
									previews={Boolean(chatSessionId) && previewsFor === chatSessionId}
									busy={agent.isLoading}
									onPreviews={loadPreviews}
									onOpen={openPanelLink}
								/>
							)}
						</>
					)}
					{/* A bot-to-bot or background-task chat has no prompt and nothing below it. */}
					{!composerShown ? null : voiceCall ? (
						<div ref={composerRef} className="absolute inset-x-0 bottom-0 z-20">
							<VoicePanel
								chatSessionId={chatSessionId}
								onClosed={() => setCall(undefined)}
							/>
						</div>
					) : (
						composer
					)}
					<ImageViewer images={images} index={viewerIndex} onNavigate={setViewerIndex} onClose={() => setViewerIndex(null)} />
					{chatSearch.query ? (
						<div hidden><ChatSearch key={`${chatSearch.query}:${chatSearch.position}`} scroll={chatScrollRef} active refreshKey={visibleMessages} initialQuery={chatSearch.query} initialPosition={chatSearch.position} /></div>
					) : null}
				</div>
				{shellShown ? <div ref={holdShell} className="absolute inset-0 z-30 flex min-h-0 min-w-0 bg-background" /> : null}
				</div>
				{browserHere && browserCovers ? (
					<div className="absolute inset-x-0 bottom-0 top-0 z-40 bg-background">
						<BrowserPane
							{...browser}
							chat={chatSessionId}
							onStop={agent.stopResponse}
							onClose={() => setBrowserHidden(true)}
						/>
					</div>
				) : null}
			</Split>
			</ResizablePanel>
			{!pageOpen && !browserCovers && <BotPanel botId={(agent.bot ?? startedBot)?.id} fold={shellShown} />}
			</ResizablePanelGroup>
			</ResizablePanel>
			{taskRoute?.taskId && (
				<TasksPanel
					list={historyList}
					title={historyTitle}
					picked={taskRoute.taskId}
					session={taskRoute.sessionId}
					onLinks={showTaskLinks}
				/>
			)}
			{channelRoute?.channelId && (
				<ChannelsPanel
					list={historyList}
					title={historyTitle}
					picked={decodeURIComponent(channelRoute.channelId)}
				/>
			)}
			{panelShown && (
				<ChatPanel
					links={links}
					coding={codingSessions}
					previews={Boolean(chatSessionId) && previewsFor === chatSessionId}
					busy={agent.isLoading}
					hidden={chatPanel.hidden}
					onToggle={chatPanel.toggle}
					onPreviews={loadPreviews}
					onOpen={openPanelLink}
				/>
			)}
			{taskLinksShown && taskLinks && <TaskLinks key={taskLinks.session} links={taskLinks.links} onOpen={openPanelLink} onClose={() => setLinksClosed(taskLinks.session)} />}
			{docShown && doc && (
				<ChatDoc file={doc.file} onOpen={(file) => setDoc({ chat: docKey, file })} onClose={() => setDoc(undefined)} />
			)}
			{browserSide ? (
				<>
					<Separator
						aria-label={t('browserPane.resize', 'Resize browser')}
						className="relative w-px shrink-0 bg-border outline-none after:absolute after:inset-y-0 after:-left-1 after:w-2 hover:bg-ring focus-visible:bg-ring"
					/>
					<Panel id="home-browser" defaultSize="45%" minSize={320} className="min-w-0">
						<BrowserPane
							{...browser}
							chat={chatSessionId}
							onStop={agent.stopResponse}
							onClose={() => setBrowserHidden(true)}
						/>
					</Panel>
				</>
			) : null}
			</ResizablePanelGroup>
			<LibraryPicker
				open={libraryPickerOpen}
				onOpenChange={setLibraryPickerOpen}
				onSelect={addLibraryFiles}
			/>
		</PageContainer>
	);
}

function Page(): ReactElement {
	return (
		<Provider>
			<PageContent />
		</Provider>
	);
}

export default Page;

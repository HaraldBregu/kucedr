import {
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
	AlertCircle,
	FileAudioIcon,
	FileCodeIcon,
	FileImageIcon,
	FileTextIcon,
	Globe,
	Link,
	Library,
	Mic,
	MonitorUp,
	Info,
	Plus,
	SquareTerminal,
	TableIcon,
	X,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Editor } from '@tiptap/react';
import { Group, Panel, Separator, useDefaultLayout } from 'react-resizable-panels';
import type { LibraryFile } from '../../../../shared/library_types';
import type { AgentPromptInputCapabilities } from '../../../../shared/agent_types';
import { attachmentLimitError } from '../../../../shared/attachment_limit';
import { workspaceFileType } from '../../../../shared/workspace';
import { PageContainer, Split } from '@/components/app/base/page';
import { AudioPlayer } from '@/components/audio-player';
import { Button } from '@/components/ui/button';
import { Toggle } from '@/components/ui/toggle';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
	Attachment,
	AttachmentAction,
	AttachmentActions,
	AttachmentContent,
	AttachmentDescription,
	AttachmentGroup,
	AttachmentMedia,
	AttachmentTitle,
} from '@/components/ui/attachment';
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
import { PromptEditor } from '@/components/prompt-editor';
import { PromptSubmit } from '@/components/prompt-submit';
import {
	PromptInputAction,
	PromptInputActions,
	usePromptInput,
	type PromptInputVoiceMode,
} from '@/components/ui/prompt-input';
import { ScrollButton } from '@/components/ui/scroll-button';
import { useChatMode, type ChatMode } from '@/contexts/chat-mode';
import { DEFAULT_CHAT_SESSION_ID, useChatSession } from '@/contexts/chat-session';
import { cn } from '@/lib/utils';
import { useIsMobile } from '@/hooks/use-mobile';
import type { StickToBottomContext } from '@/hooks/use-stick-to-bottom';
import { BrowserPane } from './browser/Pane';
import { useBrowserTabs } from './browser/state';
import { ReplyPreview } from './components/Reply';
import { ActiveSkills } from './components/Skills';
import { FollowUps } from './components/FollowUps';
import { LibraryPicker } from './components/LibraryPicker';
import { Messages } from './Messages';
import { ChatOutline } from './Outline';
import { ChatDetails } from './Details';
import { ChatAnonymous } from './Anonymous';
import { ChatCoding } from './Coding';
import { useActivity } from '@/hooks/activity';
import { ImageViewer } from '@/components/image-viewer';
import { libraryFileUrl } from '../settings/pages/library/url';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ChatSearch } from './Search';
import { chatLinks, type ChatLink, type WorkspaceIndex } from './components/links';
import type { WorkspaceTreeEntry } from '@shared/agent_types';
import { LIBRARY_DRAG_TYPE } from '../settings/pages/library/drag';
import { droppedLibraryFiles } from './attachments/library';
import { accepts } from './attachments/accepts';
import { largeAttachmentError } from './attachments/large';
import { Provider, welcomeMessage, type AgentMessage } from './context';
import {
	useAudioRecorder,
	useHomeAgent,
	useRealtimeDictation,
	useVoiceButtonMode,
	type VoiceButtonMode,
} from './hooks';
import { fileToSttAudioInput } from './hooks/stt';
import { dictationLanguage } from './hooks/language';
import { voiceButtonMode as readVoiceButtonMode } from './hooks/mode';
import { useInsertion } from './hooks/useInsertion';
import { useSilence } from './hooks/useSilence';
import type { PromptAttachment } from './attachments/types';
import { Preview } from './attachments/Preview';
import { formatFileSize } from './attachments/size';
import { attachmentPath } from './attachments/path';
import { readDraftAttachments } from './attachments/read';
import { saveDraftAttachments } from './attachments/save';
import { keepAttachment } from './attachments/keep';
import { HomeSidebar } from './Sidebar';
import { ExtensionPage, type OpenExtension } from './components/ExtensionPage';
import { ModeBackground } from './components/ModeBackground';
import { Model } from './Model';
import { Usage } from './Usage';
import { Announcer } from './Announcer';
import { UpdatesOffer } from './Updates';
import { EncryptedNotice } from './Encrypted';
import { Microphone } from './Microphone';

const IMAGE = /\.(png|jpe?g|gif|webp|bmp|svg|ico|avif)$/i;
const StableHomeSidebar = memo(HomeSidebar);
const StableModel = memo(Model);

function attachmentId(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
	return `attachment-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function formatDuration(durationMs: number): string {
	const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
	const hours = Math.floor(totalSeconds / 3600);
	const minutes = Math.floor((totalSeconds % 3600) / 60);
	const seconds = totalSeconds % 60;
	return hours > 0
		? `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
		: `${minutes}:${seconds.toString().padStart(2, '0')}`;
}

function filesToAttachments(files: File[]): PromptAttachment[] {
	return files.map((file) => ({
		id: attachmentId(),
		kind: 'file',
		file,
		path: attachmentPath(file) || undefined,
	}));
}

function RecorderErrorMessage({
	message,
	actionLabel,
	onAction,
}: {
	readonly message: string | null;
	readonly actionLabel?: string;
	readonly onAction?: () => void;
}): ReactElement | null {
	if (!message) return null;

	return (
		<div className="mb-2 flex min-w-0 items-center gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive shadow-sm">
			<AlertCircle className="size-4 shrink-0" />
			<p className="min-w-0 flex-1 truncate text-xs font-medium">{message}</p>
			{actionLabel && onAction ? (
				<Button
					type="button"
					variant="outline"
					size="xs"
					className="shrink-0 border-destructive/30 bg-background/60 text-destructive hover:bg-destructive/10 hover:text-destructive"
					onClick={onAction}
				>
					{actionLabel}
				</Button>
			) : null}
		</div>
	);
}

function EmptyConversation(): ReactElement {
	const { t } = useTranslation();
	const hour = new Date().getHours();
	const greeting = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
	return (
		<Empty className="mx-auto max-w-2xl flex-none border-0 p-0">
			<EmptyHeader className="max-w-lg flex-row gap-2">
				<LogoView className="size-10 !bg-current dark:!bg-current" />
				<EmptyTitle className="text-3xl font-bold leading-tight text-foreground">
					{t(`chat.empty.greeting.${greeting}`)}
				</EmptyTitle>
			</EmptyHeader>
		</Empty>
	);
}

function AttachmentTray({
	attachments,
	onRemove,
}: {
	readonly attachments: readonly PromptAttachment[];
	readonly onRemove: (id: string) => void;
}): ReactElement | null {
	if (attachments.length === 0) return null;

	return (
		<AttachmentGroup className="w-full" onClick={(event) => event.stopPropagation()}>
			{attachments.map((attachment) => {
				const isAudio = attachment.kind === 'audio';
				const title = isAudio
					? `Audio ${formatDuration(attachment.durationMs ?? 0)}`
					: attachment.file.name;
				const extension = attachment.file.name.split('.').pop()?.toUpperCase() ?? 'FILE';
				const isImage = attachment.file.type.startsWith('image/');
				const Icon =
					isAudio || attachment.file.type.startsWith('audio/')
						? FileAudioIcon
						: isImage
							? FileImageIcon
							: /\.(csv|xlsx?|ods)$/i.test(attachment.file.name)
								? TableIcon
								: /\.(jsx?|tsx?|json|html|css|py|sh)$/i.test(attachment.file.name)
									? FileCodeIcon
									: FileTextIcon;

				return (
					<Attachment
						key={attachment.id}
						size="sm"
						className={cn(
							'rounded-[16px] has-data-[slot=attachment-content]:px-3 has-data-[slot=attachment-content]:py-2.5 has-data-[slot=attachment-media]:p-2.5',
							isAudio ? 'w-80' : 'w-64'
						)}
					>
						<AttachmentMedia variant={isImage ? 'image' : 'icon'}>
							{isImage ? (
								<Preview
									file={attachment.file}
									path={attachment.path}
									name={attachment.file.name}
									mimeType={attachment.file.type}
								/>
							) : (
								<Icon />
							)}
						</AttachmentMedia>
						<AttachmentContent>
							<AttachmentTitle title={title}>{title}</AttachmentTitle>
							<AttachmentDescription>
								{extension} · {formatFileSize(attachment.file.size)}
							</AttachmentDescription>
						</AttachmentContent>
						<AttachmentActions>
							<AttachmentAction
								type="button"
								aria-label={`Remove ${title}`}
								onClick={() => onRemove(attachment.id)}
							>
								<X className="size-3.5" />
							</AttachmentAction>
						</AttachmentActions>
						{isAudio && attachment.url ? (
							<AudioPlayer
								src={attachment.url}
								className="basis-full border-0 bg-transparent px-1 py-1"
							/>
						) : null}
					</Attachment>
				);
			})}
		</AttachmentGroup>
	);
}

function AttachmentButton({
	disabled,
	disabledReason,
	onLibrarySelect,
	className,
}: {
	readonly disabled?: boolean;
	readonly disabledReason?: string;
	readonly onLibrarySelect: () => void;
	readonly className?: string;
}): ReactElement {
	const { triggerFileUpload } = usePromptInput();
	return (
		<DropdownMenu>
			<PromptInputAction tooltip={disabledReason ?? 'Add attachment'} showTooltipWhenDisabled={disabled}>
				<DropdownMenuTrigger asChild>
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className={cn('size-9 rounded-full text-foreground hover:bg-accent', className)}
						aria-label="Add attachment"
						disabled={disabled}
					>
						<Plus className="size-4" />
					</Button>
				</DropdownMenuTrigger>
			</PromptInputAction>
			<DropdownMenuContent align="start" side="top" className="w-52">
				<DropdownMenuItem onSelect={onLibrarySelect}>
					<Library className="size-4" />
					From Library
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={triggerFileUpload}>
					<MonitorUp className="size-4" />
					From computer
				</DropdownMenuItem>
			</DropdownMenuContent>
		</DropdownMenu>
	);
}

function VoiceButton({
	onVoiceModeRequest,
	disabled,
	disabledReason,
	mode,
	className,
}: {
	readonly onVoiceModeRequest: () => void;
	readonly disabled?: boolean;
	readonly disabledReason?: string;
	readonly mode: VoiceButtonMode;
	readonly className?: string;
}): ReactElement {
	const isDisabled = disabled || mode === 'disabled';
	const reason =
		mode === 'disabled' ? 'Choose a speech-to-text provider and model in Settings.' : disabledReason;

	const button = (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			className={cn('size-9 rounded-full text-foreground hover:bg-accent [&_svg]:size-5', className)}
			aria-label="Dictate"
			aria-description={reason}
			disabled={isDisabled}
			onClick={onVoiceModeRequest}
		>
			<Mic />
		</Button>
	);

	return (
		<Tooltip>
			<TooltipTrigger
				key={isDisabled ? 'disabled' : 'enabled'}
				render={isDisabled ? <span className="inline-flex">{button}</span> : button}
			/>
			<TooltipContent side="top" className="flex-col items-start gap-1">
				<span>Dictate</span>
				{reason ? <span className="opacity-70">{reason}</span> : null}
			</TooltipContent>
		</Tooltip>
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
	const { mode, setMode } = useChatMode();
	const { sessionId: chatSessionId } = useChatSession();
	const navigate = useNavigate();
	const workspaceRef = useRef<HTMLDivElement>(null);
	const composerRef = useRef<HTMLDivElement>(null);
	const chatScrollRef = useRef<StickToBottomContext>(null);
	const [voiceMode, setVoiceMode] = useState<PromptInputVoiceMode | null>(null);
	const [activeDictationMode, setActiveDictationMode] = useState<VoiceButtonMode | null>(null);
	const updateMode = useCallback(
		(nextMode: ChatMode): void => {
			if (nextMode === 'chat') {
				setActiveDictationMode(null);
				setVoiceMode(null);
			}
			setMode(nextMode);
		},
		[setMode]
	);
	const closeVoiceUi = useCallback((): void => {
		updateMode('chat');
	}, [updateMode]);
	const agent = useHomeAgent({ setMode: updateMode });
	const [focusRequest, setFocusRequest] = useState(0);
	useEffect(() => {
		const requestFocus = (): void => setFocusRequest((current) => current + 1);
		window.addEventListener('kucedr:focus-chat-input', requestFocus);
		return () => window.removeEventListener('kucedr:focus-chat-input', requestFocus);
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
	const insertion = useInsertion(editor);
	const dictation = useRealtimeDictation({ onTranscript: insertion.write });
	const recorder = useAudioRecorder();
	const voiceButtonMode = useVoiceButtonMode();
	const [attachments, setAttachments] = useState<PromptAttachment[]>([]);
	const [libraryPickerOpen, setLibraryPickerOpen] = useState(false);
	const [linksHidden, setLinksHidden] = useState(() => localStorage.getItem('chat-links-hidden') !== 'false');
	const [previewsFor, setPreviewsFor] = useState<string | null>(null);
	const [codingView, setCodingView] = useState(false);
	useEffect(() => localStorage.setItem('chat-links-hidden', String(linksHidden)), [linksHidden]);
	const { t } = useTranslation();
	const [chatSearch, setChatSearch] = useState<{ query: string; position?: number; session?: string }>({ query: '' });
	const browser = useBrowserTabs();
	const [browserHidden, setBrowserHidden] = useState(false);
	const browserAlive = browser.tabs.length > 0;
	const browserOpen = browserAlive && !browserHidden;
	const browserCovers = useIsMobile('(max-width: 999px)');
	const browserLayout = useDefaultLayout({
		id: 'home-browser',
		onlySaveAfterUserInteractions: true,
		panelIds: browserOpen && !browserCovers ? ['home-chat', 'home-browser'] : ['home-chat'],
	});
	useEffect(() => {
		if (!browserAlive) setBrowserHidden(false);
	}, [browserAlive]);
	useEffect(() => {
		const show = (): void => {
			setBrowserHidden(false);
			if (!browserAlive)
				void window.browserPane.command({ command: 'new', chat: chatSessionId }).catch(() => undefined);
		};
		window.addEventListener('kucedr:show-browser', show);
		return () => window.removeEventListener('kucedr:show-browser', show);
	}, [browserAlive, chatSessionId]);
	const [modelContext, setModelContext] = useState<{ providerId: string; modelId: string; contextWindow?: number }>();
	const [capabilities, setCapabilities] = useState<AgentPromptInputCapabilities | null>();
	const filesAccept =
		capabilities === undefined ? undefined : capabilities?.rules.length ? capabilities.accept : '';
	useEffect(() => {
		let active = true;
		void window.agent
			.getPromptInputCapabilities(
				modelContext?.providerId && modelContext.modelId
					? { providerId: modelContext.providerId, modelId: modelContext.modelId }
					: undefined
			)
			.then((result) => {
				if (active) setCapabilities(result);
			})
			.catch(() => undefined);
		return () => {
			active = false;
		};
	}, [modelContext?.providerId, modelContext?.modelId]);
	const location = useLocation();
	const [openExtension, setOpenExtension] = useState<OpenExtension | null>(
		(location.state as { openExtension?: OpenExtension } | null)?.openExtension ?? null
	);
	useEffect(() => {
		if ((location.state as { openExtension?: OpenExtension } | null)?.openExtension) {
			navigate(location, { replace: true, state: null });
		}
	}, [location, navigate]);

	useEffect(() => {
		const open = (event: Event): void =>
			setOpenExtension((event as CustomEvent<OpenExtension>).detail);
		const close = (): void => setOpenExtension(null);
		const show = (): void => {
			close();
			updateMode('chat');
		};
		const search = (event: Event): void => {
			setChatSearch((event as CustomEvent<{ query: string; position: number }>).detail);
		};
		window.addEventListener('kucedr:open-extension', open);
		window.addEventListener('kucedr:focus-chat-input', close);
		window.addEventListener('kucedr:show-chat', show);
		window.addEventListener('kucedr:search-chat', search);
		return () => {
			window.removeEventListener('kucedr:open-extension', open);
			window.removeEventListener('kucedr:focus-chat-input', close);
			window.removeEventListener('kucedr:show-chat', show);
			window.removeEventListener('kucedr:search-chat', search);
		};
	}, [updateMode]);
	const [attachmentsSessionId, setAttachmentsSessionId] = useState<string | null>(null);
	useEffect(() => {
		let active = true;
		setAttachments([]);
		setAttachmentsSessionId(null);
		void Promise.all(
			readDraftAttachments(chatSessionId).map(async (entry): Promise<PromptAttachment | null> => {
				try {
					const bytes = await window.agent.readPromptFile(entry.path);
					const file = new File([new Uint8Array(bytes)], entry.name, { type: entry.mimeType });
					attachmentPath(file, entry.path);
					return { id: attachmentId(), kind: 'file', file, path: entry.path };
				} catch {
					return null;
				}
			})
		).then((restored) => {
			if (!active) return;
			setAttachments((current) => [
				...restored.filter((item): item is PromptAttachment => item !== null),
				...current,
			]);
			setAttachmentsSessionId(chatSessionId);
		});
		return () => {
			active = false;
		};
	}, [chatSessionId]);
	useEffect(() => {
		if (attachmentsSessionId === chatSessionId) saveDraftAttachments(chatSessionId, attachments);
	}, [attachments, attachmentsSessionId, chatSessionId]);
	const [transcriptionErrorMessage, setTranscriptionErrorMessage] = useState<string | null>(null);
	const [attachmentError, setAttachmentError] = useState<string | null>(null);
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
	const [transcribingRecording, setTranscribingRecording] = useState(false);
	const transcriptionRunRef = useRef(0);
	const visibleMessages = useMemo(
		() => agent.chatState.messages.filter((message) => message.id !== welcomeMessage.id),
		[agent.chatState.messages]
	);
	const activeSkillIds = useMemo(() => {
		for (const message of [...agent.chatState.messages].reverse()) {
			if (message.role === 'agent' && message.skillIds !== undefined) return message.skillIds;
		}
		return [];
	}, [agent.chatState.messages]);
	const lastMessage = agent.chatState.messages.at(-1);
	const runStatus = agent.isLoading && lastMessage?.role === 'agent' ? lastMessage.state : 'idle';
	const showEmptyConversation =
		visibleMessages.length === 0 && !agent.isLoading && !agent.historyLoading;
	const [workspaceIndex, setWorkspaceIndex] = useState<WorkspaceIndex>();
	useEffect(() => {
		if (agent.isLoading) return;
		let active = true;
		// ponytail: lists the whole workspace tree after every run; watch workspace changes instead if large trees get slow
		void Promise.all([window.agent.getWorkspaceLocation(), window.agent.listWorkspaceFiles()]).then(([root, entries]) => {
			const kinds = new Map<string, 'file' | 'directory'>();
			const walk = (items: readonly WorkspaceTreeEntry[]): void => items.forEach((entry) => {
				kinds.set(entry.path.replace(/\\/g, '/'), entry.type);
				walk(entry.children ?? []);
			});
			walk(entries);
			if (active) setWorkspaceIndex({ root, kinds });
		}).catch(() => undefined);
		return () => {
			active = false;
		};
	}, [agent.isLoading, chatSessionId]);
	const links = useMemo(() => chatLinks(visibleMessages, workspaceIndex), [visibleMessages, workspaceIndex]);
	useEffect(() => {
		setChatSearch((current) => (!current.query || current.session === chatSessionId ? current : current.session === undefined ? { ...current, session: chatSessionId } : { query: '' }));
	}, [chatSessionId]);
	const replies = useMemo(() => visibleMessages.filter((message): message is AgentMessage => message.type === 'agent' && message.state === 'completed' && message.startedAtMs !== undefined && message.completedAtMs !== undefined), [visibleMessages]);
	const activity = useActivity();
	const codingSessions = useMemo(() => activity.sessions.filter((session) => session.chatId === chatSessionId), [activity.sessions, chatSessionId]);
	const sources = (links.length > 0 || replies.length > 0 || codingSessions.length > 0) && !showEmptyConversation;
	const sidePanel = sources && !linksHidden && !browserCovers;
	const showCoding = codingSessions.length > 0 && (codingView || (links.length === 0 && replies.length === 0));
	const [sourcesPopover, setSourcesPopover] = useState(false);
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
	}, [showEmptyConversation]);
	const hasPromptText = agent.input.trim().length > 0;
	const dictationStatus = dictation.status;
	const cancelDictationSession = dictation.cancel;
	const recorderStatus = recorder.status;
	const cancelRecordingSession = recorder.cancel;
	const dictationBusy =
		dictationStatus === 'checking-permission' ||
		dictationStatus === 'connecting' ||
		dictationStatus === 'finishing';
	const recordingBusy =
		recorderStatus === 'checking-permission' ||
		recorderStatus === 'stopping' ||
		transcribingRecording;
	const voiceBusy = dictationBusy || recordingBusy;
	const attachmentDisabled = voiceMode !== null || voiceBusy;
	const activeVoiceElapsedMs =
		activeDictationMode === 'record' ? recorder.elapsedMs : dictation.elapsedMs;
	const activeVoiceMuted = activeDictationMode === 'record' ? recorder.isMuted : dictation.isMuted;
	const activeVoiceStream = activeDictationMode === 'record' ? recorder.stream : dictation.stream;
	const activeVoiceSetMuted =
		activeDictationMode === 'record' ? recorder.setMuted : dictation.setMuted;
	const voiceErrorMessage =
		transcriptionErrorMessage ?? recorder.errorMessage ?? dictation.errorMessage;
	const voiceErrorAction = voiceErrorMessage?.toLowerCase().includes('microphone')
		? {
				label: 'Open Microphone settings',
				action: () => navigate('/settings/general/media/microphone'),
			}
		: undefined;
	const voiceButtonDisabledReason =
		voiceButtonMode === 'disabled'
			? 'Choose a speech-to-text provider and model in Settings.'
			: voiceBusy
				? 'Wait for the current voice operation to finish.'
				: agent.isLoading
					? 'Wait for the current response to finish.'
					: undefined;

	useEffect(() => {
		if (mode !== 'chat') return;
		if (
			dictationStatus === 'checking-permission' ||
			dictationStatus === 'connecting' ||
			dictationStatus === 'recording'
		) {
			void cancelDictationSession();
		}
		if (
			recorderStatus === 'checking-permission' ||
			recorderStatus === 'recording' ||
			recorderStatus === 'stopping'
		) {
			void cancelRecordingSession();
		}
	}, [cancelDictationSession, cancelRecordingSession, dictationStatus, mode, recorderStatus]);

	useEffect(() => () => setMode('chat'), [setMode]);

	const removeAttachment = useCallback((id: string): void => {
		setAttachmentError(null);
		setAttachments((current) =>
			current.filter((attachment) => {
				if (attachment.id !== id) return true;
				if (attachment.url) {
					URL.revokeObjectURL(attachment.url);
				}
				if (attachment.path) void window.agent.dropPromptFile(attachment.path).catch(() => undefined);
				return false;
			})
		);
	}, []);

	const clearAttachments = useCallback((): void => {
		setAttachments((current) => {
			for (const attachment of current) {
				if (attachment.url) URL.revokeObjectURL(attachment.url);
			}
			return [];
		});
	}, []);

	const addFiles = useCallback(
		(files: File[]): void => {
			const accepted = files.filter((file) => accepts(file.name, filesAccept));
			const rejected = files.filter((file) => !accepts(file.name, filesAccept));
			const limitError =
				attachmentLimitError(
					[...attachments.map((attachment) => attachment.file), ...accepted],
					capabilities?.rules ?? []
				) ?? largeAttachmentError(accepted, capabilities?.rules ?? []);
			setAttachmentError(
				[
					rejected.length > 0
						? `${rejected.map((file) => file.name).join(', ')} can't be attached to this model.`
						: undefined,
					limitError,
				]
					.filter(Boolean)
					.join(' ') || null
			);
			if (limitError) return;
			void Promise.allSettled(accepted.map((file) => keepAttachment(file, chatSessionId))).then(() =>
				setAttachments((current) => [...current, ...filesToAttachments(accepted)])
			);
		},
		[attachments, capabilities, chatSessionId, filesAccept]
	);

	const addLibraryFiles = useCallback(
		async (files: LibraryFile[]): Promise<void> => {
			try {
				// ponytail: reads every selected Library file before filtering; filter by name first if huge unsupported files get attached
				addFiles(
					await Promise.all(
						files.map(async (entry) => {
							const bytes = await window.agent.readPromptFile(entry.path);
							const file = new File([new Uint8Array(bytes)], entry.name, {
								type: workspaceFileType(entry.name).mimeType ?? '',
							});
							attachmentPath(file, entry.path);
							return file;
						})
					)
				);
			} catch {
				setAttachmentError('Could not attach Library files. Please try again.');
			}
		},
		[addFiles]
	);

	const submitPrompt = async (): Promise<void> => {
		if (agent.isLoading) {
			if (hasPromptText && attachments.length > 0) {
				setAttachmentError('Wait for the reply to finish to send files.');
				return;
			}
			await agent.handleSubmit();
			return;
		}
		if (agent.modeIds.length > 0 && !hasPromptText) return;
		const unsupported = attachments.filter((attachment) => !accepts(attachment.file.name, filesAccept));
		const limitError =
			attachmentLimitError(
				attachments.map((attachment) => attachment.file),
				capabilities?.rules ?? []
			) ?? largeAttachmentError(
				attachments.map((attachment) => attachment.file),
				capabilities?.rules ?? []
			);
		if (unsupported.length > 0 || limitError) {
			setAttachmentError(
				unsupported.length > 0
					? `${unsupported.map((attachment) => attachment.file.name).join(', ')} can't be sent to this model. Remove it to send.`
					: (limitError ?? null)
			);
			return;
		}
		const submittedFiles = attachments.map((attachment) => attachment.file);
		setAttachmentError(null);
		setChatSearch({ query: '' });
		saveDraftAttachments(chatSessionId, []);
		clearAttachments();
		await agent.handleSubmit(submittedFiles);
	};

	const returnToChat = (): void => {
		closeVoiceUi();
	};

	const startDictation = async (): Promise<void> => {
		setTranscriptionErrorMessage(null);
		const buttonMode =
			voiceButtonMode === 'disabled'
				? await readVoiceButtonMode().catch(() => voiceButtonMode)
				: voiceButtonMode;
		if (buttonMode === 'disabled') {
			setTranscriptionErrorMessage('Choose a speech-to-text provider and model in Settings.');
			return;
		}
		insertion.begin();
		setActiveDictationMode(buttonMode);
		setVoiceMode('dictation');
		updateMode('voice');
		const started = buttonMode === 'record' ? await recorder.start() : await dictation.start();
		if (!started) updateMode('chat');
	};

	const cancelDictation = async (): Promise<void> => {
		transcriptionRunRef.current += 1;
		setTranscribingRecording(false);
		if (activeDictationMode === 'record') {
			await recorder.cancel();
		} else {
			await dictation.cancel();
		}
		returnToChat();
	};

	const confirmDictation = async (): Promise<void> => {
		if (activeDictationMode === 'record') {
			const runId = transcriptionRunRef.current + 1;
			transcriptionRunRef.current = runId;
			setTranscribingRecording(true);
			setTranscriptionErrorMessage(null);

			try {
				const recording = await recorder.stop();
				if (!recording) {
					returnToChat();
					return;
				}

				try {
					const result = await window.models.transcribe.transcribe({
						audio: await fileToSttAudioInput(recording.file),
						language: dictationLanguage(),
					});
					if (transcriptionRunRef.current === runId) insertion.write(result.text.trim());
				} finally {
					if (recording.url) URL.revokeObjectURL(recording.url);
				}
			} catch (error) {
				const message =
					error instanceof Error && error.message.trim()
						? error.message
						: 'Speech transcription failed.';
				if (transcriptionRunRef.current === runId) setTranscriptionErrorMessage(message);
			} finally {
				if (transcriptionRunRef.current === runId) {
					setTranscribingRecording(false);
					returnToChat();
				}
			}
			return;
		}

		await dictation.finish();
		returnToChat();
	};

	useSilence(voiceMode === 'dictation' ? activeVoiceStream : null, (heard) =>
		void (heard ? confirmDictation() : cancelDictation())
	);
	useEffect(() => {
		const toggle = (): void => {
			if (voiceMode === 'dictation') {
				if (!voiceBusy) void confirmDictation();
			} else if (mode === 'chat' && !voiceBusy && !agent.isLoading) void startDictation();
		};
		const cancel = (event: KeyboardEvent): void => {
			if (event.key === 'Escape' && voiceMode === 'dictation') void cancelDictation();
		};
		window.addEventListener('kucedr:dictate', toggle);
		window.addEventListener('keydown', cancel);
		return () => {
			window.removeEventListener('kucedr:dictate', toggle);
			window.removeEventListener('keydown', cancel);
		};
	});

	const attachmentButton =
		voiceMode === 'dictation' ? undefined : (
			<AttachmentButton
				disabled={attachmentDisabled || filesAccept === ''}
				disabledReason={filesAccept === '' ? "This model doesn't accept files." : undefined}
				onLibrarySelect={() => setLibraryPickerOpen(true)}
				className={showEmptyConversation ? undefined : 'size-7 rounded-md'}
			/>
		);

	const modelSelect = (
		<div className="flex min-w-0 items-center text-xs text-muted-foreground">
			<StableModel sessionId={chatSessionId} onContext={setModelContext} compact={!showEmptyConversation} />
		</div>
	);

	const voiceButton = (
		<VoiceButton
			onVoiceModeRequest={() => void startDictation()}
			disabled={voiceBusy || agent.isLoading}
			disabledReason={voiceButtonDisabledReason}
			mode={voiceButtonMode}
			className={showEmptyConversation ? undefined : 'size-7 rounded-md [&_svg]:size-4'}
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
				void droppedLibraryFiles(event.dataTransfer.getData(LIBRARY_DRAG_TYPE)).then(addLibraryFiles).catch(() => setAttachmentError('Could not attach Library files. Please try again.'));
			}}
			className={cn(
				'z-20 flex justify-center',
				showEmptyConversation ? 'w-full shrink-0 px-2' : 'absolute inset-x-0 bottom-0 pb-2 pt-3',
				sidePanel && 'right-84'
			)}
		>
			{showEmptyConversation ? null : (
				<div className="pointer-events-none absolute inset-x-0 bottom-0 mx-auto h-10 max-w-4xl bg-background px-8 bg-clip-content" />
			)}
			<div className={cn('mx-auto w-full', showEmptyConversation ? 'max-w-3xl px-8' : 'max-w-4xl px-8')}>
				{online ? null : (
					<p role="status" className="mb-2 text-xs text-muted-foreground">
						You&apos;re offline. Local models still work; cloud models, web search and connected services
						need a connection.
					</p>
				)}
				{attachmentError && <p role="alert" className="mb-2 text-xs text-destructive">{attachmentError}</p>}
				<RecorderErrorMessage
					message={voiceErrorMessage}
					actionLabel={voiceErrorAction?.label}
					onAction={voiceErrorAction?.action}
				/>
				<ActiveSkills skillIds={activeSkillIds} disabled={agent.isLoading} onRemove={agent.unloadSkill} />
				<FollowUps followUps={agent.followUps} onRemove={agent.removeFollowUp} />
				{attachments.length > 0 ? (
					<div className="mb-2">
						<AttachmentTray attachments={attachments} onRemove={removeAttachment} />
					</div>
				) : null}
				<div data-slot="home-composer-container" className="relative flex flex-col bg-background">
				{showEmptyConversation ? null : (
					<div className="pointer-events-none absolute inset-x-0 bottom-full h-12 bg-gradient-to-b from-transparent to-background" />
				)}
					<PromptEditor
						placeholder={showEmptyConversation ? 'Ask anything' : agent.isLoading ? 'Send follow-up' : 'Reply'}
						ariaLabel="Message your assistant"
						value={agent.input}
						expanded={false}
						onValueChange={agent.setInput}
						modes={agent.modes}
						modeIds={agent.modeIds}
						onModeIdsChange={agent.setModeIds}
						skillIds={activeSkillIds}
						isLoading={agent.isLoading}
						maxHeight={360}
						onSubmit={() => void submitPrompt()}
						textareaRef={agent.inputRef}
						onEditorReady={setEditor}
						header={
							agent.replyTo ? (
								<ReplyPreview content={agent.replyTo.content} onCancel={agent.clearReply} />
							) : undefined
						}
						leadingAction={showEmptyConversation ? attachmentButton : undefined}
						belowContent={
							showEmptyConversation ? undefined : (
								<div className="flex items-center justify-between pt-0.5">
									<div className="flex items-center gap-1.5">
										{attachmentButton}
										<div className="group/mic flex items-center">
											{voiceButton}
											<Microphone disabled={voiceBusy} />
										</div>
									</div>
									<div className="flex min-w-0 items-center gap-1">
										{modelSelect}
										{modelContext?.modelId ? (
											<Usage
												className="h-7 rounded-md hover:bg-transparent"
												ringOnly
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
							)
						}
						voiceMode={voiceMode === 'dictation' ? voiceMode : null}
						voiceElapsedMs={activeVoiceElapsedMs}
						voiceMuted={activeVoiceMuted}
						voiceMediaStream={activeVoiceStream}
						voiceAnalyser={null}
						voiceStatus={activeDictationMode === 'record' ? (transcribingRecording ? 'Transcribing…' : 'Recording') : dictationBusy ? (dictationStatus === 'finishing' ? 'Finishing…' : 'Connecting…') : 'Listening'}
						voiceWaveformActive={true}
						onVoiceMutedChange={activeVoiceSetMuted}
						onVoiceCancel={() => void cancelDictation()}
						onVoiceConfirm={() => void confirmDictation()}
						onFilesChange={addFiles}
						filesAccept={filesAccept}
						wrapperClassName="max-w-none"
						detachedControls
						footerContent={showEmptyConversation ? modelSelect : undefined}
						className="w-full"
						inputClassName={cn(
							'rounded-xl px-2',
							showEmptyConversation && 'min-h-[114px] pt-4'
						)}
						trailingAction={
							<PromptInputActions className="justify-end gap-1.5">
								{showEmptyConversation ? voiceButton : null}
								{agent.isLoading && agent.input.trim() ? <PromptSubmit isLoading onAction={agent.stopResponse} /> : null}
								<PromptSubmit isLoading={agent.isLoading && !agent.input.trim()} disabled={!agent.isLoading && !agent.input.trim() && attachments.length === 0} onAction={() => void submitPrompt()} />
							</PromptInputActions>
						}
					/>
				</div>
			</div>
		</div>
	);

	const [viewerIndex, setViewerIndex] = useState<number | null>(null);
	const images = useMemo(() => links.flatMap((link) => (link.kind === 'asset' && IMAGE.test(link.name) ? [{ src: libraryFileUrl(link.path), alt: link.name }] : [])), [links]);
	const openLink = (link: ChatLink): void => {
		setSourcesPopover(false);
		if (link.kind === 'asset') {
			if (IMAGE.test(link.name)) setViewerIndex(images.findIndex((image) => image.alt === link.name && image.src === libraryFileUrl(link.path)));
			else void window.app.openVideo(link.path).catch(() => undefined);
		} else if (link.kind === 'web') {
			setBrowserHidden(false);
			void window.browserPane.command({ command: 'new', chat: chatSessionId, url: link.url, route: link.route }).catch(() => undefined);
		} else if (link.kind === 'folder') {
			void window.agent.revealWorkspaceEntry(link.path).catch(() => undefined);
		} else {
			navigate({ pathname: '/workspace', search: `?${new URLSearchParams({ file: link.path })}` });
		}
	};
	const sourcesPopoverButton = sources && browserCovers ? (
		<Popover open={sourcesPopover} onOpenChange={setSourcesPopover}>
			<Tooltip>
				<TooltipTrigger render={<PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" className="size-8 rounded-full dark:hover:bg-accent" aria-label={t('chat.sources.title')}><Link className="size-4" strokeWidth={1.8} /></Button></PopoverTrigger>} />
				<TooltipContent side="bottom">{t('chat.sources.title')}</TooltipContent>
			</Tooltip>
			<PopoverContent align="end" className="flex max-h-[min(70vh,36rem)] w-80 flex-col border-0 bg-transparent p-0 shadow-lg">
				<ChatDetails links={links} replies={replies} previews={Boolean(chatSessionId) && previewsFor === chatSessionId} busy={agent.isLoading} onPreviews={() => setPreviewsFor(chatSessionId)} onOpen={openLink} />
			</PopoverContent>
		</Popover>
	) : undefined;
	const infoShown = sidePanel && !showCoding;
	const sourcesLabel = infoShown ? t('chat.sources.hide') : t('chat.sources.show');
	const sourcesButton = (
		<Toggle size="sm" className="rounded-full" aria-label={sourcesLabel} aria-controls="chat-information" pressed={infoShown} onPressedChange={(pressed) => {
			setCodingView(false);
			setLinksHidden(!pressed);
		}}>
			<Info className="size-4" strokeWidth={1.8} />
		</Toggle>
	);
	const codingLabel = sidePanel && showCoding ? t('chat.coding.hide') : t('chat.coding.show');
	const codingButton = (
		<Toggle
			size="sm"
			className="rounded-full"
			aria-label={codingLabel}
			pressed={sidePanel && showCoding}
			onPressedChange={(pressed) => {
				setCodingView(pressed);
				setLinksHidden(!pressed);
			}}
		>
			<SquareTerminal className="size-4" strokeWidth={1.8} />
		</Toggle>
	);
	const panelButtons = (
		<>
			{sources && !browserCovers && (links.length > 0 || replies.length > 0) ? (
				<Tooltip>
					<TooltipTrigger render={sourcesButton} />
					<TooltipContent side="bottom">{sourcesLabel}</TooltipContent>
				</Tooltip>
			) : null}
			{sources && !browserCovers && codingSessions.length > 0 ? (
				<Tooltip>
					<TooltipTrigger render={codingButton} />
					<TooltipContent side="bottom">{codingLabel}</TooltipContent>
				</Tooltip>
			) : null}
			{chatSessionId !== DEFAULT_CHAT_SESSION_ID ? <ChatAnonymous sessionId={chatSessionId} empty={showEmptyConversation} /> : null}
		</>
	);

	return (
		<PageContainer className="overflow-hidden text-foreground">
			<Group orientation="horizontal" defaultLayout={browserLayout.defaultLayout} onLayoutChanged={browserLayout.onLayoutChanged}>
			<Panel id="home-chat" minSize={600} className="min-w-0">
			<Split
				navigationActions={sourcesPopoverButton}
				sidebar={
					<StableHomeSidebar
						refreshKey={`${chatSessionId}:${agent.isLoading}`}
						openExtension={openExtension}
					/>
				}
			>
				{openExtension && (
					<ExtensionPage extension={openExtension} onClose={() => setOpenExtension(null)} />
				)}
				<div
					ref={workspaceRef}
					data-slot="home-workspace"
					className={cn(
						'@container/chat relative isolate flex min-h-0 min-w-0 flex-1 flex-col bg-background text-foreground',
						openExtension && 'hidden',
						showEmptyConversation && 'overflow-y-auto'
					)}
				>
					<ModeBackground modes={agent.modes} modeIds={agent.modeIds} status={runStatus} />
					<Announcer key={chatSessionId} message={lastMessage} loading={agent.isLoading} />
					<UpdatesOffer />
					<EncryptedNotice />
					{(!showEmptyConversation || (browserAlive && !browserOpen) || chatSessionId !== DEFAULT_CHAT_SESSION_ID) && (
						<div className={cn('absolute right-2 top-3 z-40 flex items-start gap-1 sm:right-3', sidePanel && 'right-87 sm:right-87')}>
							{browserAlive && !browserOpen ? (
								<Tooltip>
									<TooltipTrigger
										render={
											<Button
												type="button"
												variant="ghost"
												size="icon"
												className="rounded-full"
												aria-label="Show browser"
												onClick={() => setBrowserHidden(false)}
											>
												<Globe className="size-4" strokeWidth={1.8} />
											</Button>
										}
									/>
									<TooltipContent side="bottom">Show browser</TooltipContent>
								</Tooltip>
							) : null}
							<div className="flex flex-col items-center gap-1">
								{panelButtons}
							</div>
						</div>
					)}
					{showEmptyConversation ? (
						<div className="flex min-h-[calc(50dvh+7rem)] w-full shrink-0 flex-col justify-end gap-4 pb-6 pt-10">
							<div className="mx-auto flex w-full max-w-3xl flex-col items-center px-4">
								{agent.historyError ? (
									<Empty role="alert" className="flex-none border-0 p-0">
										<EmptyHeader>
											<EmptyTitle>Could not load this chat</EmptyTitle>
											<EmptyDescription>
												Its messages could not be read. Try again, or start a new chat.
											</EmptyDescription>
										</EmptyHeader>
										<EmptyContent>
											<Button type="button" variant="outline" size="sm" onClick={agent.retryHistory}>
												Try again
											</Button>
										</EmptyContent>
									</Empty>
								) : (
									<EmptyConversation />
								)}
							</div>
							{composer}
						</div>
					) : (
						<>
							<ChatContainerRoot
								className="min-h-0 p-0 [scrollbar-gutter:auto]"
								contextRef={chatScrollRef}
							>
								<ChatContainerContent className="mx-auto min-h-full w-full max-w-4xl gap-5 px-12 pt-6" scrollClassName={sidePanel ? 'pr-86' : undefined}>
									<Messages
										sessionId={voiceMode === null ? chatSessionId : undefined}
										messages={visibleMessages}
										isLoading={agent.isLoading}
										voiceMode={voiceMode !== null}
										activeAgentId={agent.chatState.activeAgentId}
										onEdit={agent.editUserMessage}
										onReply={agent.replyToMessage}
										onRegenerate={agent.regenerate}
										modes={agent.modes}
										onAction={agent.runModeAction}
										onContinue={agent.continueReply}
									/>
									<ChatContainerScrollAnchor className="h-[calc(var(--composer-height,7rem)+3rem)]" />
								</ChatContainerContent>
								<ChatOutline key={chatSessionId} messages={visibleMessages} />
								<div className={cn('pointer-events-none absolute inset-x-0 bottom-[calc(var(--composer-height,7rem)+0.75rem)] z-30 px-4', sidePanel && 'right-84')}>
									<div className="mx-auto flex w-full max-w-4xl justify-center">
										<ScrollButton
											type="button"
											aria-label="Scroll to latest"
											className="pointer-events-auto dark:bg-muted dark:hover:bg-accent"
										/>
									</div>
								</div>
							</ChatContainerRoot>
							{composer}
						</>
					)}
					<ImageViewer images={images} index={viewerIndex} onNavigate={setViewerIndex} onClose={() => setViewerIndex(null)} />
					{sidePanel ? (
						<div className="absolute bottom-4 right-4 top-3 z-30 flex w-80 flex-col">{showCoding ? <ChatCoding sessions={codingSessions} /> : <ChatDetails links={links} replies={replies} previews={Boolean(chatSessionId) && previewsFor === chatSessionId} busy={agent.isLoading} onPreviews={() => setPreviewsFor(chatSessionId)} onOpen={openLink} />}</div>
					) : null}
					{chatSearch.query ? (
						<div hidden><ChatSearch key={`${chatSearch.query}:${chatSearch.position}`} scroll={chatScrollRef} active refreshKey={visibleMessages} initialQuery={chatSearch.query} initialPosition={chatSearch.position} /></div>
					) : null}
				</div>
				{browserOpen && browserCovers ? (
					<div className="absolute inset-x-0 bottom-0 top-0 z-40 bg-background">
						<BrowserPane
							tabs={browser.tabs}
							acting={browser.acting}
							chat={chatSessionId}
							onStop={agent.stopResponse}
							onClose={() => setBrowserHidden(true)}
						/>
					</div>
				) : null}
			</Split>
			</Panel>
			{browserOpen && !browserCovers ? (
				<>
					<Separator
						aria-label="Resize browser"
						className="relative w-px shrink-0 bg-border outline-none after:absolute after:inset-y-0 after:-left-1 after:w-2 hover:bg-ring focus-visible:bg-ring"
					/>
					<Panel id="home-browser" defaultSize="45%" minSize={320} className="min-w-0">
						<BrowserPane
							tabs={browser.tabs}
							acting={browser.acting}
							chat={chatSessionId}
							onStop={agent.stopResponse}
							onClose={() => setBrowserHidden(true)}
						/>
					</Panel>
				</>
			) : null}
			</Group>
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

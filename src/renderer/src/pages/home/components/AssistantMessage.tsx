import { Claims } from './Claims';
import { memo, useMemo, useState, type MouseEvent, type ReactElement, type ReactNode } from 'react';
import { defaultUrlTransform } from 'react-markdown';
import { AudioPlayer } from '@/components/audio-player';
import { VideoPlayer } from '@/components/video-player';
import { ImageViewer, type ViewerImage } from '@/components/image-viewer';
import { ChevronRight, Copy, RefreshCw, Reply, ThumbsDown, ThumbsUp, Volume2 } from '@kucedr/icons';
import { Markdown } from '@/components/prompt-kit/markdown';
import { Message, MessageActions } from '@/components/prompt-kit/message';
import { LoadingState } from '@/components/loading-state';
import { ToolActivityGroup } from './ToolActivityGroup';
import { ToolPermissionCard } from './ToolPermissionCard';
import { Button } from '@/components/ui/button';
import { BotAvatarView } from '@/components/app/bots/avatar';
import type { BotAvatar } from '@shared/bot';
import { isRemoteUrl } from '@/lib/remote';
import { LOCAL_AGENT_URL } from '@shared/schemes';
import { libraryFileUrl } from '@/pages/library/url';
import { cn } from '@/lib/utils';
import { type AgentMessage, type AgentToolPart } from '../context';
import { useReadMessageAloud } from '../hooks';
import { markdownComponents } from './markdown';
import { statusLabel, isRunningState } from './status';
import { Insights } from '../Insights';
import { UserInputCard } from './UserInputCard';
import { ScreenSourceCard } from './ScreenSourceCard';
import { McpAuthorizationCard } from './McpAuthorizationCard';
import { KeyCard } from './KeyCard';
import { Topup } from './Topup';
import { PluginScriptCard } from './PluginScriptCard';

import { Hidden } from './Hidden';
import { Granted } from './Granted';
import { Sent } from './Sent';
import { ImageGallery } from './ImageGallery';
import { Sites } from './Sites';
import { BotCards } from '../bots/Cards';
import { cardedBots } from '../bots/carded';
import { generatedMedia } from './media';
import { messageTime } from './time';
import { useTranslation } from 'react-i18next';
import { spaced } from '@/spaces/spaced';

function isLocalImagePath(value: string): boolean {
	return (
		/^[A-Za-z]:[\\/]/.test(value) || // Windows drive path (C:\... or C:/...)
		value.startsWith('\\\\') || // Windows UNC path
		value.startsWith('/') // POSIX absolute path
	);
}

function localResourceUrl(path: string): string {
	// The host selects how the main process resolves the path: 'file' for an
	// absolute path, 'agent' for a path relative to the agent data directory. The
	// host is required because local-resource is a standard scheme, so without it
	// Chromium would swallow the first path segment as the URL host.
	const posixPath = path.replace(/\\/g, '/');
	if (!isLocalImagePath(path)) {
		const url = new URL(LOCAL_AGENT_URL);
		url.pathname = `/${posixPath.replace(/^\/+/, '').replaceAll('%', '%25')}`;
		return spaced(url).toString();
	}
	return libraryFileUrl(path);
}

// react-markdown drops URLs whose scheme is not in its safe list, and a Windows
// drive letter (C:) looks exactly like a scheme, so preserve local file paths and
// defer to the default transform for everything else.
function transformImageUrl(url: string): string {
	return isLocalImagePath(url) ? url : defaultUrlTransform(url);
}

function resolveLocalImagePath(
	src: string | undefined,
	imagePaths: readonly string[]
): string | undefined {
	if (!src) return undefined;
	const isWindowsDrivePath = /^[A-Za-z]:[\\/]/.test(src);
	if (!isWindowsDrivePath && /^[a-z][a-z0-9+.-]*:/i.test(src)) return undefined;
	let decoded = src;
	try {
		decoded = decodeURIComponent(src);
	} catch {
		// keep src as-is when it contains malformed percent sequences
	}
	const decodedPosix = decoded.replace(/\\/g, '/');
	const matched = imagePaths.find((path) => {
		const posix = path.replace(/\\/g, '/');
		return posix === decodedPosix || posix.endsWith(`/${decodedPosix}`);
	});
	if (matched) return matched;
	return undefined;
}

function isScriptTool(tool: AgentToolPart): boolean {
	return (
		tool.type === 'run_plugin_script' ||
		(tool.type === 'application' && (tool.input as { action?: unknown } | null | undefined)?.action === 'script_run')
	);
}

function isCardTool(tool: AgentToolPart): boolean {
	return (
		isScriptTool(tool) ||
		tool.type === 'ask' ||
		tool.type === 'select_screen_source' ||
		tool.type === 'request_mcp_authorization'
	);
}

function fileName(path: string): string {
	return path.slice(Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\')) + 1);
}

// The media tool displays its result automatically via the standalone
// block. Suppress that only when the model actually embeds the file as a markdown
// image (![...](...)); a plain-text mention or link must not hide the image.
function contentEmbedsImage(content: string, path: string): boolean {
	const name = fileName(path);
	if (!name) return false;
	const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return new RegExp(`!\\[[^\\]]*\\]\\(<?[^\\n]*${escaped}`).test(content);
}

function removeGeneratedImageEmbeds(content: string, imagePaths: readonly string[]): string {
	return content.replace(/!\[[^\]]*\]\(([^()\n]+)\)/g, (match, destination: string) => {
		const src = destination
			.trim()
			.replace(/^<|>$/g, '')
			.replace(/^file:\/\//i, '');
		return resolveLocalImagePath(src, imagePaths) ? '' : match;
	});
}

function normalizeImageLinks(content: string): string {
	return content.replace(/!\[([^\]]*)\]\(([^()\n]+)\)/g, (match, alt: string, dest: string) => {
		// react-markdown's default urlTransform strips file: URLs, so rewrite
		// them to plain absolute paths served via local-resource://. Windows paths
		// use backslashes, which the markdown parser percent-encodes and mangles, so
		// switch local paths to forward slashes before they reach the parser.
		let destination = dest.trim().replace(/^file:\/\//i, '');
		if (isLocalImagePath(destination)) {
			destination = destination.replace(/\\/g, '/');
		}
		if (destination.includes(' ') && !destination.startsWith('<')) {
			destination = `<${destination}>`;
		}
		return destination === dest.trim() ? match : `![${alt}](${destination})`;
	});
}

function statusLabelContent(
	message: AgentMessage,
	isStreaming: boolean,
	label: string
): ReactNode {
	if (isStreaming && isRunningState(message.state)) {
		return <LoadingState label={label} startedAtMs={message.startedAtMs} />;
	}

	return label;
}

export const AssistantMessage = memo(function AssistantMessage({
	sessionId,
	message,
	isStreaming = false,
	showHeader = false,
	bot,
	className,
	onReply,
	canRegenerate = false,
	onRegenerate,
	canAct = false,
	onContinue,
	searched = '',
}: {
	readonly sessionId?: string;
	readonly message: AgentMessage;
	readonly isStreaming?: boolean;
	readonly showHeader?: boolean;
	readonly bot?: { readonly name: string; readonly avatar: BotAvatar };
	readonly className?: string;
	readonly onReply?: (message: Pick<AgentMessage, 'id' | 'content'>) => void;
	readonly canRegenerate?: boolean;
	readonly onRegenerate?: (messageId: string) => void;
	readonly canAct?: boolean;
	readonly onContinue?: (prompt: string) => void;
	// The addresses the chat's web searches found, one per line.
	readonly searched?: string;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const { speak, isSpeaking, errorMessage: speakErrorMessage, clearError } = useReadMessageAloud();
	const isRunning = isStreaming && isRunningState(message.state);

	const displayContent = message.content;
	const messageText = displayContent.trim();
	const hasTools = message.tools.length > 0;
	const cardTools = message.tools.filter(isCardTool);
	const activityTools = message.tools.filter((tool) => !isCardTool(tool));
	const generated = useMemo(() => generatedMedia(message.tools), [message.tools]);
	const carded = bot ? undefined : cardedBots(message.tools);
	const mediaPaths = useMemo(() => generated.flatMap(({ paths }) => paths), [generated]);
	const generatedImagePaths = generated
		.filter(({ kind }) => kind === 'image')
		.flatMap(({ paths }) => paths);
	const standaloneImagePaths =
		generatedImagePaths.length > 1
			? generatedImagePaths
			: generatedImagePaths.filter((path) => !contentEmbedsImage(message.content, path));
	const markdownContent =
		standaloneImagePaths.length > 1
			? removeGeneratedImageEmbeds(displayContent, standaloneImagePaths)
			: displayContent;
	const hasContent = markdownContent.trim().length > 0;
	const standaloneMediaPaths = generated
		.filter(({ kind }) => kind !== 'image')
		.flatMap(({ kind, paths }) => paths.map((path) => ({ kind, path })))
		.filter(({ path }) => !contentEmbedsImage(message.content, path));
	const messageMarkdownComponents = useMemo(() => ({
		...markdownComponents,
		img: ({ src, alt }: { src?: string; alt?: string }) => {
			const localPath = resolveLocalImagePath(src, mediaPaths);
			const mediaKind = generated.find(({ paths }) => localPath && paths.includes(localPath))?.kind;
			const safeSource = src && !isLocalImagePath(src) ? src : undefined;
			if (localPath && mediaKind === 'audio') {
				return (
					<AudioPlayer
						src={localResourceUrl(localPath)}
						className="mb-4 mt-2 w-1/2"
						onContextMenu={() => void window.app.showAudioContextMenu(localPath)}
					/>
				);
			}
			if (localPath && mediaKind === 'video') {
				return (
					<VideoPlayer
						src={localResourceUrl(localPath)}
						controls
						className="mb-4 mt-2 w-1/2 overflow-hidden rounded-xl border border-border/50"
						onOpenFile={() => void window.app.openVideo(localPath)}
						onContextMenu={() => void window.app.showVideoContextMenu(localPath)}
					/>
				);
			}
			if (!localPath && safeSource && isRemoteUrl(safeSource)) {
				const Link = markdownComponents.a ?? 'a';
				return <Link href={safeSource}>{alt || safeSource}</Link>;
			}
			return (
				<img
					src={localPath ? localResourceUrl(localPath) : safeSource}
					alt={alt ?? ''}
					className="my-2 h-auto max-w-full rounded-lg border border-border/50"
					onContextMenu={
						localPath ? () => void window.app.showImageContextMenu(localPath) : undefined
					}
				/>
			);
		},
	}), [generated, mediaPaths]);
	const showActivity =
		hasTools ||
		(message.state !== 'idle' && message.state !== 'completed') ||
		Boolean(message.errorText);
	const label = statusLabel(message.toolSelection ? {
		...message,
		toolSelection: {
			...message.toolSelection,
			names: message.toolSelection.names.map((name) => t(`agentTools.names.${name}`, { defaultValue: name })),
		},
	} : message, {
		selecting: t('chat.toolSelection.selecting'),
		selected: (names) => t('chat.toolSelection.selected', { tools: names }),
	}, t);
	const labelContent = statusLabelContent(message, isStreaming, label);
	const statusClassName = cn(
		'truncate py-1 text-base font-medium',
		message.state === 'error' ? 'text-destructive' : 'text-muted-foreground'
	);

	const copyMessage = (): void => {
		if (messageText.length === 0) return;
		void (async () => {
			if (navigator.clipboard?.writeText) {
				const copied = await navigator.clipboard.writeText(messageText).then(
					() => true,
					() => false
				);
				if (copied) return;
			}

			const textarea = document.createElement('textarea');
			textarea.value = messageText;
			textarea.setAttribute('readonly', '');
			textarea.style.position = 'fixed';
			textarea.style.left = '-9999px';
			document.body.appendChild(textarea);
			textarea.select();
			document.execCommand('copy');
			document.body.removeChild(textarea);
		})();
	};

	const speakMessage = (): void => {
		if (messageText.length === 0 || isSpeaking) return;
		clearError();
		speak(message.content);
	};

	const readAloudTitle =
		speakErrorMessage ?? (isSpeaking ? t('chat.message.readingAloud', 'Reading message aloud') : t('chat.message.readAloud', 'Read message aloud'));

	const [viewer, setViewer] = useState<{ images: ViewerImage[]; index: number | null }>({ images: [], index: null });
	const openImage = (event: MouseEvent<HTMLDivElement>): void => {
		const target = event.target as HTMLElement;
		if (!(target instanceof HTMLImageElement) || target.closest('button, [aria-hidden="true"]') || !event.currentTarget.contains(target)) return;
		const images = [
			...new Map(
				[...event.currentTarget.querySelectorAll('img')].filter((img) => !img.closest('[aria-hidden="true"]')).map((img) => [img.src, { src: img.src, alt: img.alt }])
			).values(),
		];
		setViewer({ images, index: images.findIndex((image) => image.src === target.src) });
	};

	// A bot's reply shows only its text, copy, reply and time; its header opens the steps and the other actions.
	const [open, setOpen] = useState(false);
	const details = !bot || open;

	const [rating, setRating] = useState(message.rating);
	const rate = (value: 'good' | 'bad'): void => {
		if (!sessionId || !message.runId) return;
		const previous = rating;
		const next = rating === value ? undefined : value;
		setRating(next);
		void window.agent.rateMessage(sessionId, message.runId, next ?? null).catch(() => setRating(previous));
	};

	const reply = message.runId ?? message.completedAtMs;
	const insights = sessionId && reply !== undefined && !isStreaming && message.state !== 'idle'
		? <Insights key={sessionId + ':' + reply} sessionId={sessionId} reply={reply} message={message} />
		: null;
	const time = !isRunning && message.completedAtMs !== undefined
		? <span className={cn('text-[11.5px] whitespace-nowrap tabular-nums', !bot && 'ml-auto')}>{messageTime(message.completedAtMs, i18n.language)}</span>
		: null;
	const header = bot && (
		<>
			<BotAvatarView avatar={bot.avatar} className="size-6" />
			<span className="truncate font-medium">{bot.name}</span>
			{(isRunning || message.state === 'error') && (
				<span className={cn('truncate', message.state === 'error' ? 'text-destructive' : 'text-muted-foreground')}>{labelContent}</span>
			)}
		</>
	);
	return (
		<Message data-chat-response={message.id} className={cn('flex w-full flex-col [&_:not(button,[aria-hidden=true])>img:not([aria-hidden=true])]:cursor-zoom-in', className)} onClick={openImage}>
			<ImageViewer
				images={viewer.images}
				index={viewer.index}
				onNavigate={(index) => setViewer((current) => ({ ...current, index }))}
				onClose={() => setViewer((current) => ({ ...current, index: null }))}
			/>
			{bot && (showHeader || showActivity) && (hasTools ? (
				<Button
					type="button"
					variant="ghost"
					aria-expanded={open}
					className="h-auto w-fit max-w-full justify-start gap-2 bg-transparent! px-0 py-0.5 text-sm font-normal hover:bg-transparent"
					onClick={() => setOpen(!open)}
				>
					{header}
					<ChevronRight className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform', open && 'rotate-90')} />
				</Button>
			) : (
				<div className="flex w-fit max-w-full items-center gap-2 py-0.5 text-sm">{header}</div>
			))}
			{activityTools.length > 0 && details && (
				<ToolActivityGroup
					tools={activityTools}
					isActive={isRunning}
					startedAtMs={message.startedAtMs}
					completedAtMs={message.completedAtMs}
					stepsOnly={Boolean(bot)}
				/>
			)}
			{cardTools.map((tool) => {
				const pending =
					message.pendingUserInput?.toolCallId === tool.toolCallId
						? message.pendingUserInput
						: undefined;
				if (tool.type === 'ask')
					return <UserInputCard key={tool.toolCallId} tool={tool} pending={pending} />;
				if (tool.type === 'select_screen_source')
					return <ScreenSourceCard key={tool.toolCallId} tool={tool} pending={pending} />;
				if (tool.type === 'request_mcp_authorization')
					return <McpAuthorizationCard key={tool.toolCallId} tool={tool} pending={pending} />;
				return <div key={tool.toolCallId} data-chat-script={tool.toolCallId}><PluginScriptCard tool={tool} /></div>;
			})}
			{message.pendingPermission && (
				<ToolPermissionCard
					key={message.pendingPermission.toolCallId}
					permission={message.pendingPermission}
				/>
			)}
			{carded && <BotCards all={carded.all} names={carded.names} />}
			{standaloneImagePaths.length > 0 && (
				<ImageGallery
					paths={standaloneImagePaths}
					toSource={localResourceUrl}
					onContextMenu={(path) => void window.app.showImageContextMenu(path)}
				/>
			)}
			{standaloneMediaPaths.length > 0 && (
				<div className="flex w-full flex-col gap-2">
					{standaloneMediaPaths.map(({ kind, path }) => {
						if (kind === 'audio') {
							return (
								<AudioPlayer
									key={path}
									src={localResourceUrl(path)}
									className="mb-4 w-1/2"
									onContextMenu={() => void window.app.showAudioContextMenu(path)}
								/>
							);
						}
						return kind === 'video' ? (
							<VideoPlayer
								key={path}
								src={localResourceUrl(path)}
								controls
								className="mb-4 w-1/2 overflow-hidden rounded-xl border border-border/50"
								onOpenFile={() => void window.app.openVideo(path)}
								onContextMenu={() => void window.app.showVideoContextMenu(path)}
							/>
						) : null;
					})}
				</div>
			)}
			{hasContent && (
				<>
					<div
						id={`assistant-message-${message.id}-content`}
						data-slot="assistant-message-content"
						className={cn(
							'relative min-w-0 max-w-full',
							bot && 'w-full rounded-[18px] rounded-tl-sm bg-muted px-[1em] py-[0.55em]'
						)}
					>
						{markdownContent ? (
							<Markdown
								className={cn(
									'min-w-0 max-w-full break-words text-(length:--chat-text-size) leading-[1.55] text-foreground/90 [overflow-wrap:anywhere]',
									isRunning &&
										"[&>:last-child]:after:ml-0.5 [&>:last-child]:after:inline-block [&>:last-child]:after:h-[1.07em] [&>:last-child]:after:w-[0.5em] [&>:last-child]:after:animate-caret [&>:last-child]:after:bg-foreground [&>:last-child]:after:align-[-0.14em] [&>:last-child]:after:content-['']"
								)}
								components={messageMarkdownComponents}
								urlTransform={transformImageUrl}
							>
								{normalizeImageLinks(markdownContent)}
							</Markdown>
						) : null}
						{!isStreaming && markdownContent ? <Claims content={markdownContent} /> : null}
					</div>
					{!bot && !isStreaming && <Sites content={markdownContent} searched={searched} />}
					<MessageActions className="mt-1 gap-1">
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							className="text-muted-foreground hover:text-foreground"
							aria-label={t('chat.message.copy', 'Copy message')}
							title={t('chat.message.copy', 'Copy message')}
							onClick={copyMessage}
						>
							<Copy className="size-3.5" />
						</Button>
						{details && <Button
							type="button"
							variant="ghost"
							size="icon-xs"
							className={cn(
								'text-muted-foreground hover:text-foreground',
								speakErrorMessage && 'text-destructive hover:text-destructive'
							)}
							aria-label={t('chat.message.readAloud', 'Read message aloud')}
							title={readAloudTitle}
							disabled={isSpeaking}
							onClick={speakMessage}
						>
							<Volume2 className="size-3.5" />
						</Button>}
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							className="text-muted-foreground hover:text-foreground"
							aria-label={t('chat.message.reply', 'Reply')}
							title={t('chat.message.reply', 'Reply')}
							disabled={!onReply || !messageText}
							onClick={() => onReply?.({ id: message.id, content: messageText })}
						>
							<Reply className="size-3.5" />
						</Button>
						{bot && time}
						{details && onRegenerate && message.state !== 'error' && (
							<Button
								type="button"
								variant="ghost"
								size="icon-xs"
								className="text-muted-foreground hover:text-foreground"
								aria-label={t('chat.regenerate.label')}
								title={t('chat.regenerate.label')}
								disabled={!canRegenerate}
								onClick={() => onRegenerate(message.id)}
							>
								<RefreshCw className="size-3.5" />
							</Button>
						)}
						{details && sessionId && message.runId && !isStreaming && message.state !== 'error' && (
							<>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									className={cn('text-muted-foreground hover:text-foreground', rating === 'good' && 'text-foreground')}
									aria-label={t('chat.rating.good')}
									aria-pressed={rating === 'good'}
									title={t('chat.rating.good')}
									onClick={() => rate('good')}
								>
									<ThumbsUp className="size-3.5" />
								</Button>
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									className={cn('text-muted-foreground hover:text-foreground', rating === 'bad' && 'text-foreground')}
									aria-label={t('chat.rating.bad')}
									aria-pressed={rating === 'bad'}
									title={t('chat.rating.bad')}
									onClick={() => rate('bad')}
								>
									<ThumbsDown className="size-3.5" />
								</Button>
							</>
						)}
					{details && (
						<>
							{insights}
							{!isRunning && <Hidden text={messageText} />}
							<Granted tools={message.tools} />
							{!isRunning && <Sent tools={message.tools} />}
						</>
					)}
					{!bot && time}
					</MessageActions>
				</>
			)}
			{!hasContent && details && insights && <MessageActions className="mt-1 gap-1">{insights}</MessageActions>}
			{isStreaming && message.budgetWarning && (
				<p role="status" className="text-sm text-muted-foreground">
					{t(message.budgetWarning.unit === 'turns' ? 'settings.runBudget.warningTurns' : 'settings.runBudget.warningTokens', {
						used: message.budgetWarning.used,
						limit: message.budgetWarning.limit,
					})}
				</p>
			)}
			{message.truncated && !isRunning && (
				<p role="status" className="text-sm text-muted-foreground">
					{t('chat.cut.notice')}
				</p>
			)}
			{message.truncated && canAct && onContinue && (
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="mt-1 self-start"
					onClick={() => onContinue(t('chat.cut.prompt'))}
				>
					{t('chat.cut.continue')}
				</Button>
			)}
			{isStreaming && message.retry && (
				<p role="status" className="text-sm text-muted-foreground">
					{t('chat.retrying', { attempt: message.retry.attempt, attempts: message.retry.attempts })}
				</p>
			)}
			{!bot && showActivity && !hasTools && (
				<div className="flex w-full flex-col">
					<span className={statusClassName}>
						{labelContent}
					</span>
				</div>
			)}
			{message.state === 'error' && message.errorText && message.errorText !== messageText && (
				<p className="text-sm text-destructive">{message.errorText}</p>
			)}
			{message.state === 'error' && message.errorText?.includes('Buy credits in Settings > Account') && <Topup />}
			{onRegenerate && canRegenerate && message.state === 'error' && message.keyProvider && (
				<KeyCard providerId={message.keyProvider} onSaved={() => onRegenerate(message.id)} />
			)}
			{onRegenerate && message.state === 'error' && (
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="mt-1 self-start"
					disabled={!canRegenerate}
					onClick={() => onRegenerate(message.id)}
				>
					<RefreshCw />
					{t('chat.regenerate.retry')}
				</Button>
			)}
		</Message>
	);
});

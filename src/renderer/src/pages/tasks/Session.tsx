import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from '@/components/ui/chat-container';
import { ScrollButton } from '@/components/ui/scroll-button';
import { chatLinks, type ChatLink, type WorkspaceIndex } from '@/pages/home/components/links';
import { Branch } from '@/pages/home/components/Branch';
import { Folder } from '@/pages/home/components/Folder';
import { workspaceIndex } from '@/pages/home/components/workspace';
import { historyToChatMessages, type HomeChatMessage } from '@/pages/home/context';
import { Messages } from '@/pages/home/Messages';

// One session of a background task, read only, on the right side of the tasks page. With onLinks, it tells the documents
// and links it names, for the details container beside it. folder: the task's own, when it has one.
export function TaskSession({
	sessionId,
	folder,
	onLinks,
}: {
	readonly sessionId: string;
	readonly folder?: string;
	readonly onLinks?: (sessionId: string, links: readonly ChatLink[]) => void;
}): ReactElement {
	const { t } = useTranslation();
	const [messages, setMessages] = useState<HomeChatMessage[]>();
	const [workspace, setWorkspace] = useState<WorkspaceIndex>();
	const listed = Boolean(onLinks);
	useEffect(() => {
		if (listed) void workspaceIndex().then((index) => setWorkspace({ ...index, folder })).catch(() => undefined);
	}, [listed, sessionId, folder]);
	const links = useMemo(
		() => (listed && messages ? chatLinks(messages, workspace) : []).flatMap((link) => (link.kind === 'asset' ? [] : [link])),
		[listed, messages, workspace]
	);
	useEffect(() => onLinks?.(sessionId, links), [onLinks, sessionId, links]);
	useEffect(() => {
		let active = true;
		void window.agent
			.getLastMessages(sessionId)
			.then((history) => {
				if (active) setMessages(historyToChatMessages(history));
			})
			.catch(() => {
				if (active) setMessages([]);
			});
		return () => {
			active = false;
		};
	}, [sessionId]);
	if (!messages?.length)
		return <p className="px-3 text-xs text-muted-foreground">{t(messages ? 'settings.cron.inbox.noReport' : 'chat.coding.loading')}</p>;
	return (
		<>
			<ChatContainerRoot className="min-h-0 p-0 [scrollbar-gutter:auto]">
				<ChatContainerContent className="mx-auto min-h-full w-full max-w-4xl gap-5 px-4 pt-4">
					<Messages
						sessionId={sessionId}
						messages={messages}
						isLoading={false}
						voiceMode={false}
						readOnly
						all
						onEdit={async () => false}
						onReply={() => undefined}
						onRegenerate={async () => false}
						onContinue={() => undefined}
					/>
					<ChatContainerScrollAnchor className="h-16" />
				</ChatContainerContent>
				<div className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4">
					<ScrollButton type="button" aria-label={t('chat.scrollToLatest', 'Scroll to latest')} className="pointer-events-auto dark:bg-muted dark:hover:bg-accent" />
				</div>
			</ChatContainerRoot>
			<div className="mx-auto flex w-full max-w-4xl shrink-0 items-start gap-1 px-4">
				<Folder sessionId={sessionId} />
				<Branch sessionId={sessionId} />
			</div>
		</>
	);
}

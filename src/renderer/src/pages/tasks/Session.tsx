import { useEffect, useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ChatContainerContent, ChatContainerRoot, ChatContainerScrollAnchor } from '@/components/ui/chat-container';
import { ScrollButton } from '@/components/ui/scroll-button';
import { Entry } from '@/pages/home/components/Entry';
import { chatLinks, type ChatLink, type WorkspaceIndex } from '@/pages/home/components/links';
import { Source } from '@/pages/home/components/Source';
import { workspaceIndex } from '@/pages/home/components/workspace';
import { historyToChatMessages, type HomeChatMessage } from '@/pages/home/context';
import { Messages } from '@/pages/home/Messages';

// One session of a background task, read only, on the right side of the tasks page. With onOpen, the documents and links
// it made are listed above it, each opening with a click.
export function TaskSession({ sessionId, onOpen }: { readonly sessionId: string; readonly onOpen?: (link: ChatLink) => void }): ReactElement {
	const { t } = useTranslation();
	const [messages, setMessages] = useState<HomeChatMessage[]>();
	const [workspace, setWorkspace] = useState<WorkspaceIndex>();
	const listed = Boolean(onOpen);
	useEffect(() => {
		if (listed) void workspaceIndex().then(setWorkspace).catch(() => undefined);
	}, [listed, sessionId]);
	const links = useMemo(
		() => (listed && messages ? chatLinks(messages, workspace) : []).flatMap((link) => (link.kind === 'asset' ? [] : [link])),
		[listed, messages, workspace]
	);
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
		{onOpen && links.length > 0 && (
			<ul aria-label={t('chat.sources.title')} className="flex max-h-48 shrink-0 flex-col gap-0.5 overflow-y-auto border-b border-border pb-1">
				{links.map((link) => (
					<li key={link.key}>
						{link.kind === 'web' ? <Source link={link} load={false} onOpen={() => onOpen(link)} /> : <Entry link={link} onOpen={() => onOpen(link)} />}
					</li>
				))}
			</ul>
		)}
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
		</>
	);
}

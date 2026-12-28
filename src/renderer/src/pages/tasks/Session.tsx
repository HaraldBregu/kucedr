import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { historyToChatMessages, type HomeChatMessage } from '@/pages/home/context';
import { Messages } from '@/pages/home/Messages';

// One session of a background task, read only, on the right side of the tasks page.
export function TaskSession({ sessionId }: { readonly sessionId: string }): ReactElement {
	const { t } = useTranslation();
	const [messages, setMessages] = useState<HomeChatMessage[]>();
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
		<div className="flex flex-col gap-5 px-1.5 pb-4">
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
		</div>
	);
}

import { useEffect, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Markdown } from '@/components/prompt-kit/markdown';
import { Button } from '@/components/ui/button';
import { markdownComponents } from '@/pages/home/components/markdown';

// The right sidebar body of the tasks page: the last answer of one run of the picked task.
export function TaskResult({
	sessionId,
	error,
	onOpen,
}: {
	readonly sessionId: string;
	readonly error?: string;
	readonly onOpen?: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [text, setText] = useState<string | null>(null);
	useEffect(() => {
		let active = true;
		void window.agent
			.getLastMessages(sessionId)
			.then((messages) => {
				if (active) setText(messages.findLast((message) => message.role === 'assistant' && message.content?.trim())?.content ?? '');
			})
			.catch(() => {
				if (active) setText('');
			});
		return () => {
			active = false;
		};
	}, [sessionId]);
	return (
		<div className="flex flex-col gap-3 px-1.5">
			{error && <p className="text-xs text-destructive wrap-anywhere">{error}</p>}
			{text ? (
				<Markdown className="min-w-0 max-w-full break-words text-sm [overflow-wrap:anywhere]" components={markdownComponents}>
					{text}
				</Markdown>
			) : (
				<p className="text-xs text-muted-foreground">{text === null ? t('chat.coding.loading') : t('settings.cron.inbox.noReport')}</p>
			)}
			{onOpen && (
				<Button type="button" variant="outline" size="sm" className="self-start" onClick={onOpen}>
					{t('settings.cron.history.openChat')}
				</Button>
			)}
		</div>
	);
}

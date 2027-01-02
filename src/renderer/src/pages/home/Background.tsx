import { Loader2, SquareTerminal } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { useBoard } from '@/hooks/board';

export function ChatBackground({ sessionId }: { readonly sessionId: string }): React.JSX.Element | null {
	const { t } = useTranslation();
	const running = useBoard().filter((entry) => entry.state === 'running' && entry.chatId === sessionId);
	const count = running.filter((entry) => entry.kind === 'script').length;
	const tasks = running.length - count;
	if (running.length === 0) return null;
	return (
		<p role="status" className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
			{tasks > 0 ? <Loader2 aria-hidden="true" className="size-3 animate-spin" /> : <SquareTerminal aria-hidden="true" className="size-3" />}
			{[
				count > 0 ? t('chat.background', { count }) : '',
				tasks > 0 ? t('chat.backgroundTasks', { count: tasks }) : '',
			]
				.filter(Boolean)
				.join(' · ')}
		</p>
	);
}

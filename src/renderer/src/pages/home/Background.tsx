import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useBoard } from '@/hooks/board';

export function ChatBackground({ sessionId }: { readonly sessionId: string }): React.JSX.Element | null {
	const { t } = useTranslation();
	const count = useBoard().filter(
		(entry) => entry.kind === 'script' && entry.state === 'running' && entry.chatId === sessionId
	).length;
	if (count === 0) return null;
	return (
		<p role="status" className="mb-2 flex items-center gap-1.5 text-xs text-muted-foreground">
			<Loader2 aria-hidden="true" className="size-3 animate-spin" />
			{t('chat.background', { count })}
		</p>
	);
}

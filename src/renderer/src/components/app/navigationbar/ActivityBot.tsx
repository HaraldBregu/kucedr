import { MessageSquare } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { BoardEntry } from '@shared/event_types';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { ActivityRow } from './ActivityRow';

// What a bot ended with, or told the user with its notify tool.
export function ActivityBot({
	entry,
	unseen,
	onOpenChat,
}: {
	readonly entry: BoardEntry;
	readonly unseen: boolean;
	readonly onOpenChat: (entry: { workspaceId: string; chatId: string }) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const failed = entry.state === 'failed';
	const { chatId } = entry;
	return (
		<ActivityRow
			status={failed ? 'failed' : 'idle'}
			label={failed}
			title={entry.name ?? entry.id}
			time={entry.endedAt}
			meta={[entry.notice ? t('activity.bots.notice') : '', entry.task ?? ''].filter(Boolean).join(' · ')}
			actions={
				chatId && (
					<Button
						type="button"
						variant="ghost"
						size="icon-xs"
						aria-label={t('activity.openChat')}
						onClick={() => onOpenChat({ workspaceId: entry.workspaceId, chatId })}
					>
						<MessageSquare />
					</Button>
				)
			}
		>
			{entry.text && (
				<p
					className={cn(
						'line-clamp-2 text-xs break-words',
						failed ? 'text-destructive' : entry.notice || unseen ? 'text-foreground' : 'text-muted-foreground'
					)}
				>
					{entry.text}
				</p>
			)}
		</ActivityRow>
	);
}

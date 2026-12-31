import { MessageSquare } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { BoardEntry } from '@shared/event_types';
import { formatDuration } from '@/components/prompt-kit/duration';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { ChatLink } from '@/pages/home/components/links';
import { ActivityRow } from './ActivityRow';
import { Outcome } from './outcome';

// What a bot ended with, or told the user with its notify tool.
export function ActivityBot({
	entry,
	unseen,
	foreign,
	onOpenChat,
	onOpenLink,
}: {
	readonly entry: BoardEntry;
	readonly unseen: boolean;
	readonly foreign?: string;
	readonly onOpenChat: (entry: { workspaceId: string; chatId: string }) => void;
	readonly onOpenLink: (link: ChatLink) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const failed = entry.state === 'failed';
	const { chatId } = entry;
	const said = entry.detail ?? entry.text;
	return (
		<ActivityRow
			status={failed ? 'failed' : 'idle'}
			label={failed}
			title={entry.name ?? entry.id}
			time={entry.endedAt}
			meta={[
				entry.notice ? t('activity.bots.notice') : '',
				entry.task ?? '',
				entry.durationMs === undefined ? '' : t('activity.runs.took', { duration: formatDuration(entry.durationMs) }),
			]
				.filter(Boolean)
				.join(' · ')}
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
			brief={
				entry.text && (
					<p
						className={cn(
							'line-clamp-2 text-xs break-words',
							failed ? 'text-destructive' : entry.notice || unseen ? 'text-foreground' : 'text-muted-foreground'
						)}
					>
						{entry.text}
					</p>
				)
			}
			details={
				(chatId ?? said) && (
					<Outcome
						session={foreign ? undefined : chatId}
						at={entry.endedAt}
						note={foreign || failed || entry.notice ? said : undefined}
						failed={failed}
						onOpen={onOpenLink}
					>
						{foreign && chatId && (
							<Button
								type="button"
								variant="outline"
								size="xs"
								className="self-start"
								onClick={() => onOpenChat({ workspaceId: entry.workspaceId, chatId })}
							>
								{t('activity.switch', { name: foreign })}
							</Button>
						)}
					</Outcome>
				)
			}
		/>
	);
}

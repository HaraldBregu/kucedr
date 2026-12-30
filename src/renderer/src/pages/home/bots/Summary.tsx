import { createElement, type ReactElement } from 'react';
import { MoreVertical, PauseCircle } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { Bot, BotTaskInput } from '@shared/bot';
import { taskTriggers } from '@shared/triggers/list';
import { BOT_PAUSE_AFTER } from '@shared/bot_paused';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { taskIcon } from '@/pages/tasks/icon';
import { describeTriggers } from './triggers/summary';

// A background task as one line: a click opens it, the ⋮ button or a right-click its menu.
export function TaskSummary({ task, tasks, bots = [], paused, dense, onOpen, onMenu }: {
	readonly task: BotTaskInput;
	readonly tasks: readonly BotTaskInput[];
	readonly bots?: readonly Bot[];
	readonly paused?: boolean;
	// Its text starts at the edge of what holds it, for the bots window sidebar.
	readonly dense?: boolean;
	readonly onOpen: () => void;
	readonly onMenu: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const failed = paused && !task.paused;
	const trigger = describeTriggers(taskTriggers(task), bots, t, tasks);
	return (
		<div
			className={cn('flex items-start rounded-md hover:bg-sidebar-accent', dense && '-mx-1.5')}
			onContextMenu={(event) => {
				event.preventDefault();
				onMenu();
			}}
		>
			<button
				type="button"
				onClick={onOpen}
				className={cn('flex min-w-0 flex-1 items-start gap-2 rounded-md py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring', dense ? 'px-1.5' : 'px-3')}
			>
				{createElement(paused || task.paused ? PauseCircle : taskIcon(task.trigger), {
					className: cn('mt-0.5 size-4 shrink-0', failed ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground'),
					'aria-hidden': true,
				})}
				<span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
					<span className="line-clamp-2 text-sm leading-5">{task.text.trim() || t('bots.task', 'Task')}</span>
					<span title={trigger} className="line-clamp-2 text-xs text-muted-foreground">{trigger}</span>
					{task.paused && <span className="text-xs text-muted-foreground">{t('bots.taskPausedByYou', 'Paused. It starts only when you run it.')}</span>}
					{failed && <span className="text-xs text-amber-700 dark:text-amber-400">{t('bots.taskPaused', { count: BOT_PAUSE_AFTER, defaultValue: 'Paused after {{count}} failed runs in a row. Run it now from the bot to start it again.' })}</span>}
				</span>
			</button>
			<Button type="button" variant="ghost" size="icon-xs" className={cn('mt-1.5 shrink-0 text-muted-foreground', !dense && 'mr-1')} aria-label={t('common.more', 'More')} title={t('common.more', 'More')} onClick={onMenu}>
				<MoreVertical />
			</Button>
		</div>
	);
}

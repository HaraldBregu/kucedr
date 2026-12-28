import { useState, type ReactElement } from 'react';
import { Bot as BotIcon, ChevronDown, ChevronRight, Clock, Folder, Globe, Hand, Laptop, ListTodo, PauseCircle, Webhook } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Bot, BotTaskInput } from '@shared/bot';
import { BOT_PAUSE_AFTER } from '@shared/bot_paused';
import { cn } from '@/lib/utils';
import { describeTrigger } from './triggers/describe';

const icons = { schedule: Clock, start: Clock, files: Folder, webhook: Webhook, page: Globe, event: BotIcon, task: ListTodo, device: Laptop, manual: Hand };

export function TaskSummary({ task, tasks, bots = [], paused, onOpen }: {
	readonly task: BotTaskInput;
	readonly tasks: readonly BotTaskInput[];
	readonly bots?: readonly Bot[];
	readonly paused?: boolean;
	readonly onOpen?: () => void;
}): ReactElement {
	const { t } = useTranslation();
	const [expanded, setExpanded] = useState(false);
	const Icon = paused ? PauseCircle : icons[task.trigger?.kind ?? 'manual'];
	const trigger = describeTrigger(task.trigger, bots, t, tasks);
	return (
		<button
			type="button"
			aria-expanded={onOpen ? undefined : expanded}
			onClick={onOpen ?? (() => setExpanded(!expanded))}
			className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
		>
			<Icon className={cn('mt-0.5 size-4 shrink-0', paused ? 'text-amber-600 dark:text-amber-400' : 'text-muted-foreground')} aria-hidden="true" />
			<span className="grid min-w-0 flex-1 gap-0.5 wrap-anywhere">
				<span className={cn('text-sm leading-5', expanded ? 'whitespace-pre-wrap' : 'line-clamp-2')}>{task.text.trim() || t('bots.task', 'Task')}</span>
				<span title={trigger} className={cn('text-xs text-muted-foreground', !expanded && 'line-clamp-2')}>{trigger}</span>
				{paused && <span className="text-xs text-amber-700 dark:text-amber-400">{t('bots.taskPaused', { count: BOT_PAUSE_AFTER, defaultValue: 'Paused after {{count}} failed runs in a row. Run it now from the bot to start it again.' })}</span>}
			</span>
			{onOpen ? <ChevronRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" /> : <ChevronDown className={cn('mt-0.5 size-4 shrink-0 text-muted-foreground', expanded && 'rotate-180')} aria-hidden="true" />}
		</button>
	);
}

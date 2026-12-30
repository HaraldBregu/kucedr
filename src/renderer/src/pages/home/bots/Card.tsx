import type { ReactElement } from 'react';
import { CircleAlert, LoaderCircle, Power } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { taskTriggers } from '@shared/triggers/list';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { Badge } from '@/components/ui/badge';
import { APP_EVENTS } from '@/lib/events';
import { cn } from '@/lib/utils';
import { taskIcon } from '@/pages/tasks/icon';
import { describeTriggers } from './triggers/summary';

// A bot as a card in a reply; a click opens its chat, a right-click the menu it has in the sidebar. full: the card of one bot, with its model and background tasks.
export function BotCard({ bot, bots, full }: { readonly bot: Bot; readonly bots: readonly Bot[]; readonly full: boolean }): ReactElement {
	const { t } = useTranslation();
	const tasks = bot.tasks ?? [];
	const failed = !bot.status && bot.runs?.[0]?.error;
	return (
		<button
			type="button"
			title={t('bots.message', { name: bot.name, defaultValue: 'Message {{name}}' })}
			className="flex size-full min-w-0 flex-col gap-2.5 rounded-xl bg-card p-3 text-left text-sm text-card-foreground ring-1 ring-foreground/10 transition-colors outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring [&_img]:cursor-pointer!"
			onClick={() => window.dispatchEvent(new CustomEvent(APP_EVENTS.openBot, { detail: bot.id }))}
			onContextMenu={(event) => {
				event.preventDefault();
				window.dispatchEvent(new CustomEvent(APP_EVENTS.botMenu, { detail: bot.id }));
			}}
		>
			<span className="flex w-full min-w-0 items-center gap-2.5">
				<BotAvatarView avatar={bot.avatar} className={full ? 'size-12' : 'size-9'} />
				<span className="grid min-w-0 flex-1">
					<span className="truncate font-medium">{bot.name}</span>
					{bot.detail && <span className="truncate text-xs text-muted-foreground">{bot.detail}</span>}
				</span>
				{bot.disabled ? (
					<Badge variant="secondary"><Power />{t('bots.disabled', 'Disabled')}</Badge>
				) : bot.status ? (
					<Badge variant="secondary"><LoaderCircle className="animate-spin motion-reduce:animate-none" />{t('bots.working', 'Working')}</Badge>
				) : failed ? (
					<Badge variant="destructive"><CircleAlert />{t('bots.failedShort', 'Last run failed')}</Badge>
				) : null}
			</span>
			{bot.description && (
				<span className={cn('text-xs leading-5 text-muted-foreground wrap-anywhere', full ? 'line-clamp-8 whitespace-pre-line' : 'line-clamp-2')}>{bot.description}</span>
			)}
			{full && bot.model && <Badge variant="outline" className="max-w-full"><span className="truncate">{bot.model.modelId}</span></Badge>}
			{tasks.length > 0 && !full && <span className="mt-auto text-xs text-muted-foreground">{t('bots.backgroundTasks', 'Background tasks')} · {tasks.length}</span>}
			{tasks.length > 0 && full && (
				<span className="grid w-full gap-2 border-t border-border pt-2.5">
					<span className="text-xs font-medium">{t('bots.backgroundTasks', 'Background tasks')}</span>
					{tasks.map((task) => {
						const Icon = taskIcon(task.trigger);
						return (
							<span key={task.id} className="flex min-w-0 items-start gap-2 text-xs">
								<Icon className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
								<span className="grid min-w-0">
									<span className="truncate">{task.text}</span>
									<span className="truncate text-muted-foreground">{describeTriggers(taskTriggers(task), bots, t, tasks)}</span>
								</span>
							</span>
						);
					})}
				</span>
			)}
		</button>
	);
}

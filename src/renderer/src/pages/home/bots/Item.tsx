import type { CSSProperties, MouseEventHandler, ReactElement } from 'react';
import { ChevronRight, CircleAlert, LoaderCircle, Power } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import type { AgentSessionSummary } from '@shared/agent_types';
import type { BotChats } from '@shared/bot';
import { taskTriggers } from '@shared/triggers/list';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { TextShimmer } from '@/components/prompt-kit/text-shimmer';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { describeSchedule } from '../../settings/pages/tasks/schedule';
import { ago } from './ago';
import { running } from './running';

export function BotItem({
	bot,
	chats,
	latest,
	at,
	waiting,
	active,
	onClick,
	onContextMenu,
}: BotChats & {
	readonly latest?: AgentSessionSummary;
	// When the bot's last message was, in a chat or in its background work; left out, the time of the latest chat.
	readonly at?: number;
	readonly waiting?: string;
	readonly active: boolean;
	readonly onClick: () => void;
	readonly onContextMenu?: MouseEventHandler<HTMLButtonElement>;
}): ReactElement {
	const { t, i18n } = useTranslation();
	const count = running(bot, chats);
	const working = count > 0;
	const failure = working ? undefined : bot.runs?.[0]?.error;
	const time = at ?? (latest && (latest.lastMessageAtMs ?? latest.updatedAtMs ?? latest.createdAtMs));
	const scheduled = bot.tasks?.flatMap((task) => taskTriggers(task).flatMap((trigger) => (trigger.kind === 'schedule' ? [trigger.cron] : [])))[0];
	return (
		<SidebarMenuButton
			type="button"
			size="lg"
			tooltip={bot.name}
			isActive={active}
			aria-current={active}
			className="relative h-auto min-w-0 gap-2 rounded-lg px-2.5 py-1.5 data-[active=true]:font-normal group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:rounded-md"
			onClick={onClick}
			onContextMenu={onContextMenu}
		>
			<BotAvatarView avatar={bot.avatar} className="size-8 shrink-0 group-data-[collapsible=icon]:size-5.5" />
			<span className="grid min-w-0 flex-1 gap-0.5 group-data-[collapsible=icon]:hidden">
				<span className="flex min-w-0 items-baseline gap-2">
					<span className="truncate text-xs font-medium text-sidebar-foreground">{bot.name}</span>
					{time !== undefined && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{ago(time, i18n.language)}</span>}
				</span>
				{bot.disabled ? (
					<span className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
						<Power className="size-3 shrink-0" aria-hidden="true" />
						<span className="truncate">{t('bots.disabled', 'Disabled')}</span>
					</span>
				) : waiting ? (
					<span className="flex min-w-0 items-center gap-1 text-xs text-amber-500" title={waiting}>
						<CircleAlert className="size-3 shrink-0" aria-hidden="true" />
						<span className="truncate">{t('bots.needsYou', 'Needs you')}</span>
					</span>
				) : working ? (
					<TextShimmer
						duration={2}
						className="truncate text-xs"
						style={{ '--foreground': 'var(--muted-foreground)' } as CSSProperties}
					>
						{bot.status?.task || t('bots.working', 'Working')}
					</TextShimmer>
				) : failure ? (
					<span className="truncate text-xs text-destructive" title={failure}>
						{t('bots.failedShort', 'Last run failed')}
					</span>
				) : (
					<span className="truncate text-xs text-muted-foreground">
						{bot.detail?.trim() || latest?.title?.trim() || (scheduled ? describeSchedule(scheduled, t) : t('bots.noChats', 'No chats yet'))}
					</span>
				)}
			</span>
			{working && (
				<span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-amber-500 group-data-[collapsible=icon]:absolute group-data-[collapsible=icon]:top-0 group-data-[collapsible=icon]:right-0 group-data-[collapsible=icon]:rounded-full group-data-[collapsible=icon]:bg-background" title={t('bots.sessionsRunning', '{{count}} sessions running', { count })}>
					<span className="group-data-[collapsible=icon]:hidden">{count}</span>
					<LoaderCircle className="size-4.5 animate-spin motion-reduce:animate-none group-data-[collapsible=icon]:size-3" aria-hidden="true" />
				</span>
			)}
			<ChevronRight className="size-4.5 shrink-0 text-sidebar-foreground group-data-[collapsible=icon]:hidden" />
		</SidebarMenuButton>
	);
}

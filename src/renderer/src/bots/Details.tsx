import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { Bot } from '@shared/bot';
import { BotAvatarView } from '@/components/app/bots/avatar';
import { BotRow } from '@/pages/home/bots/Row';
import { BotSection } from '@/pages/home/bots/Section';
import { describeTrigger } from '@/pages/home/bots/triggers/describe';

// The right sidebar of the bots window: who the bot is and what it does on its own.
export function Details({ bot }: { readonly bot: Bot }): ReactElement {
	const { t } = useTranslation();
	return (
		<aside
			aria-label={bot.name}
			className="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto border-l border-sidebar-border/60 bg-sidebar p-3 pt-12 text-sidebar-foreground max-[999px]:hidden"
		>
			<div className="flex flex-col items-center gap-2 text-center">
				<BotAvatarView avatar={bot.avatar} className="size-16" />
				<h2 className="text-sm font-medium">{bot.name}</h2>
				{bot.detail?.trim() && <p className="text-sm text-muted-foreground">{bot.detail.trim()}</p>}
			</div>
			{bot.tasks && bot.tasks.length > 0 && (
				<BotSection title={t('bots.backgroundTasks', 'Background tasks')}>
					{/* ponytail: no bot list here, so a task started by another bot reads "another bot", not its name */}
					{bot.tasks.map((task) => (
						<BotRow key={task.id} title={<span className="line-clamp-2">{task.text}</span>} hint={describeTrigger(task.trigger, [], t)} />
					))}
				</BotSection>
			)}
		</aside>
	);
}
